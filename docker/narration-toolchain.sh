#!/bin/sh
set -eu
mkdir -p /opt/video/models /tmp/narration-build
cd /tmp/narration-build
curl -fsSL https://github.com/ggml-org/whisper.cpp/archive/refs/tags/v1.9.5.tar.gz -o whisper.tar.gz
printf '%s  %s\n' ff1a9053feb509ff9d7729703355541ae9690073a6b1c40eb692c962e0dc1720 whisper.tar.gz | sha256sum -c -
tar -xzf whisper.tar.gz
cmake -S whisper.cpp-1.9.5 -B build -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/opt/video -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_METAL=OFF -DGGML_ACCELERATE=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF
case "${VIDEO_BUILD_JOBS:-2}" in
  1|2|3|4|5|6|7|8) ;;
  *) echo "VIDEO_BUILD_JOBS must be between 1 and 8" >&2; exit 1 ;;
esac
cmake --build build --target whisper-cli -j"${VIDEO_BUILD_JOBS:-2}"
cp build/bin/whisper-cli /opt/video/bin/
cp whisper.cpp-1.9.5/LICENSE /opt/video/source/Whisper-LICENSE
cp whisper.tar.gz /opt/video/source/
cp /tmp/narration-toolchain.sh /opt/video/source/narration-build.sh
curl -fsSL --retry 3 --retry-all-errors --retry-delay 2 --connect-timeout 30 --max-time 300 https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin -o /opt/video/models/ggml-base.bin
printf '%s  %s\n' 60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe /opt/video/models/ggml-base.bin | sha256sum -c -
cp /opt/video/source/Whisper-LICENSE /opt/video/models/LICENSE
