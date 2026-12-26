# An organization's Pi with the wizards apps in it, run by the Manage-App (one container per organization, its data in
# the volume `/data`). Build from the repository's root:
#   docker build -f host/Dockerfile -t wizards-pi .
FROM node:26.15.1-bookworm-slim AS packages
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git python3 make g++ \
	&& rm -rf /var/lib/apt/lists/*
# Pi Roam from its source: npm's 1.11.0 has no `pi-roam login`, which signs a hosted Pi in. Its own release script
# packs and installs it; the machine daemons are those npm has.
ARG PI_COMMIT=a6f957f279b5ae6285b0e72070719d962ba17c20
WORKDIR /source
RUN git init -q && git fetch -q --depth 1 https://github.com/earendil-works/pi.git "$PI_COMMIT" \
	&& git checkout -q FETCH_HEAD \
	&& npm ci --ignore-scripts --no-audit --no-fund \
	&& (cd /tmp && npm pack --silent @earendil-works/pi-env@1.11.0 && tar -xzf earendil-works-pi-env-*.tgz) \
	&& cp -R /tmp/package/bin packages/env/ \
	&& npm run hydrate:model-data \
	&& chmod -R 755 packages/env/bin \
	&& npm run release:roam:local -- --out /pi --skip-test
# The version of Pi's lock file: with newer ones a chat shows **bold** as it is written.
RUN cd /pi/install && npm pkg set overrides.marked-cjk-friendly=0.1.2 \
	&& rm -rf node_modules package-lock.json && npm install --ignore-scripts --no-audit --no-fund
WORKDIR /wizards
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=peer --ignore-scripts --no-audit --no-fund

FROM node:26.15.1-bookworm-slim
RUN apt-get update \
	&& apt-get install -y --no-install-recommends ca-certificates git openssh-client procps ripgrep tini \
	&& rm -rf /var/lib/apt/lists/*
COPY --from=packages /pi/install /opt/pi
COPY --from=packages /wizards /opt/wizards
COPY plugins /opt/wizards/plugins
COPY kit /opt/wizards/kit
COPY logic /opt/wizards/logic
COPY ui /opt/wizards/ui
COPY host/policy.json /etc/pi/pi.json
COPY host/*.mjs /opt/host/
RUN ln -s /opt/pi/node_modules/.bin/pi-roam /usr/local/bin/pi-roam \
	# A Pi that refuses the plugins fails the build.
	&& pi-roam start --dir /tmp/try && pi-roam stop --dir /tmp/try && rm -rf /tmp/try
VOLUME /data
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s \
	CMD ["node", "-e", "fetch('http://127.0.0.1:8799/').then(()=>process.exit(0),()=>process.exit(1))"]
ENTRYPOINT ["tini", "--", "node", "--disable-warning=ExperimentalWarning", "/opt/host/start.mjs"]
