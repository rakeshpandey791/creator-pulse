import type { Db } from "mongodb";
import type {
  SynthesisTake,
  SynthesisProvenance,
} from "@creator-pulse/contracts";
export type SynthesisRecord = SynthesisTake & {
  owner: string;
  projectId: string;
  hash: string;
  requestKey: string;
  characters: number;
  reserved: boolean;
  provenance: SynthesisProvenance;
};
export type SynthesisControl = {
  _id: "elevenlabs";
  version: number;
  total: number;
  owners: Record<string, number>;
  records: SynthesisRecord[];
};
export interface SynthesisLedger {
  atomic<T>(change: (state: SynthesisControl) => T): Promise<T>;
  snapshot(): Promise<SynthesisControl>;
}
const empty = (): SynthesisControl => ({
  _id: "elevenlabs",
  version: 0,
  total: 0,
  owners: {},
  records: [],
});
export class MemorySynthesisLedger implements SynthesisLedger {
  state = empty();
  async snapshot() {
    return structuredClone(this.state);
  }
  async atomic<T>(change: (s: SynthesisControl) => T) {
    const next = structuredClone(this.state);
    const result = change(next);
    next.version++;
    this.state = next;
    return structuredClone(result);
  }
}
/** Durable compare-and-swap: account and creator reservations change in one document. */
export class MongoSynthesisLedger implements SynthesisLedger {
  constructor(private readonly db: Db) {}
  async snapshot() {
    const c = this.db.collection<SynthesisControl>("video_synthesis");
    try {
      await c.updateOne(
        { _id: "elevenlabs" },
        { $setOnInsert: empty() },
        { upsert: true },
      );
    } catch (e) {
      if (!e || typeof e !== "object" || !("code" in e) || e.code !== 11000)
        throw e;
    }
    const s = await c.findOne({ _id: "elevenlabs" });
    if (!s) throw Error("Narration usage unavailable");
    return s;
  }
  async atomic<T>(change: (s: SynthesisControl) => T) {
    for (let i = 0; i < 32; i++) {
      const old = await this.snapshot(),
        next = structuredClone(old);
      const result = change(next);
      next.version++;
      if (Buffer.byteLength(JSON.stringify(next)) > 7 * 1024 * 1024)
        throw Error("Narration storage capacity reached");
      const r = await this.db
        .collection<SynthesisControl>("video_synthesis")
        .replaceOne({ _id: "elevenlabs", version: old.version }, next);
      if (r.modifiedCount) return result;
    }
    throw Error("Narration usage is busy; no voice request was started");
  }
}
