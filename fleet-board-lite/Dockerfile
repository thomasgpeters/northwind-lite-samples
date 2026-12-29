# Fleet board lite: one container, one program, one SQLite file.
#   docker build -t fleet-board-lite .
#   docker run -d -p 8080:8080 -v board-data:/data fleet-board-lite
#
# The first build compiles Wt, which takes a while (about 15 to 30 minutes on a laptop). It is its own layer,
# so later builds, after a change to src/, take a minute or two.
ARG UBUNTU_VERSION=22.04

FROM ubuntu:${UBUNTU_VERSION} AS build
ARG WT_VERSION=4.12.5
ARG WT_TARBALL_SHA256=
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates curl cmake make g++ zlib1g-dev libsqlite3-dev \
        libboost-dev libboost-thread-dev libboost-program-options-dev libboost-filesystem-dev libboost-system-dev \
    && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL -o /tmp/wt.tar.gz "https://github.com/emweb/wt/archive/refs/tags/${WT_VERSION}.tar.gz" \
    && if [ -n "${WT_TARBALL_SHA256}" ]; then echo "${WT_TARBALL_SHA256}  /tmp/wt.tar.gz" | sha256sum -c -; fi \
    && mkdir /wt && tar xzf /tmp/wt.tar.gz -C /wt --strip-components=1 \
    && cmake -S /wt -B /tmp/wt-build -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/opt/wt -DSHARED_LIBS=ON \
        -DBUILD_EXAMPLES=OFF -DBUILD_TESTS=OFF -DINSTALL_RESOURCES=ON -DENABLE_SSL=OFF -DENABLE_LIBWTDBO=OFF \
        -DENABLE_LIBWTTEST=OFF -DENABLE_HARU=OFF -DENABLE_PANGO=OFF -DENABLE_OPENGL=OFF -DENABLE_UNWIND=OFF \
        -DENABLE_SAML=OFF -DCONNECTOR_FCGI=OFF -DWT_WRASTERIMAGE_IMPLEMENTATION=none \
    && cmake --build /tmp/wt-build -j"$(nproc)" && cmake --install /tmp/wt-build \
    && rm -rf /tmp/wt-build /wt /tmp/wt.tar.gz

COPY CMakeLists.txt /app/CMakeLists.txt
COPY src/ /app/src/
COPY tests/database_test.cpp /app/tests/database_test.cpp
# The build stops here if the database rules or the persistence test fail.
RUN cmake -S /app -B /tmp/app -DCMAKE_PREFIX_PATH=/opt/wt -DCMAKE_BUILD_TYPE=Release \
    && cmake --build /tmp/app -j"$(nproc)" \
    && ctest --test-dir /tmp/app --output-on-failure
# The shared libraries the program needs besides the system's own
RUN mkdir -p /out/lib && ldd /tmp/app/web | awk '/=> \//{print $3}' | grep -E 'libwt|libboost|libsqlite3' | xargs cp -L -t /out/lib/

FROM ubuntu:${UBUNTU_VERSION}
RUN apt-get update && apt-get install -y --no-install-recommends wget ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 1000 --create-home app \
    && mkdir -p /data && chown app:app /data
COPY --from=build /out/lib/ /app/lib/
COPY --from=build /tmp/app/web /app/web
COPY --from=build /opt/wt/share/Wt/resources /app/docroot/resources
COPY docroot/ /app/docroot/
COPY wt_config.xml /app/wt_config.xml

# VCP Lite's convention: the program listens on PORT, and what it keeps goes in /data
ENV PORT=8080 DATA_DIR=/data LD_LIBRARY_PATH=/app/lib
VOLUME /data
USER app
WORKDIR /app
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD wget -qO /dev/null "http://localhost:${PORT}/" || exit 1
CMD ["/bin/sh", "-c", "exec /app/web --docroot /app/docroot --approot /app -c /app/wt_config.xml --http-address 0.0.0.0 --http-port ${PORT}"]
