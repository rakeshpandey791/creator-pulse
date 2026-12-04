#!/bin/sh
set -eu
# Source builds only: no GPL/nonfree codec dependencies or downloaded opaque binaries.
mkdir -p /opt/video/source /tmp/video-build
cd /tmp/video-build
curl -fsSL https://github.com/cisco/openh264/archive/refs/tags/v2.6.0.tar.gz -o openh264.tar.gz
printf '%s  %s\n' 558544ad358283a7ab2930d69a9ceddf913f4a51ee9bf1bfb9e377322af81a69 openh264.tar.gz | sha256sum -c -
tar -xzf openh264.tar.gz
cd openh264-2.6.0
make -j2 ENABLE_ASM=No
make install PREFIX=/opt/video
cp LICENSE /opt/video/source/OpenH264-LICENSE
cd /tmp/video-build
curl -fsSL https://ffmpeg.org/releases/ffmpeg-8.0.1.tar.xz -o ffmpeg.tar.xz
printf '%s  %s\n' 05ee0b03119b45c0bdb4df654b96802e909e0a752f72e4fe3794f487229e5a41 ffmpeg.tar.xz | sha256sum -c -
tar -xf ffmpeg.tar.xz
cd ffmpeg-8.0.1
PKG_CONFIG_PATH=/opt/video/lib/pkgconfig ./configure --prefix=/opt/video --disable-everything --disable-autodetect --disable-network --disable-gpl --disable-nonfree --disable-x86asm --enable-libopenh264 --enable-ffmpeg --enable-ffprobe --enable-zlib --enable-protocol=file,pipe --enable-demuxer=image2,wav,mov,matroska,mp3 --enable-muxer=mp4,wav,image2,null --enable-decoder=png,pcm_s16le,pcm_s24le,pcm_s32le,h264,aac,opus,vorbis,mp3float --enable-encoder=png,libopenh264,aac,pcm_s16le --enable-filter=scale,format,fps,aresample,anull,null --extra-cflags=-I/opt/video/include --extra-ldflags=-L/opt/video/lib
make -j2
make install
cp COPYING.LGPLv2.1 /opt/video/source/FFmpeg-COPYING.LGPLv2.1
cp ffbuild/config.log /opt/video/source/FFmpeg-config.log
cp /tmp/video-build/ffmpeg.tar.xz /tmp/video-build/openh264.tar.gz /opt/video/source/
# Retain exact corresponding source and build recipe beside distributed executables.
cp /tmp/video-toolchain.sh /opt/video/source/build.sh
