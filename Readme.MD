# FireAlert

FireAlert alerts you when satellites detect a fire or heat anomaly near your forest. It is built by [Plant-for-the-Planet](https://www.plant-for-the-planet.org).

This repo is a Yarn workspace with two apps:

- `apps/server`: Next.js server (API, CRON jobs, web pages and docs)
- `apps/nativeapp`: React Native app for iOS and Android

## Quick start

```shell
nvm install && npm install -g corepack && corepack enable   # Node from .nvmrc, Yarn 4
yarn install
cp .env.sample .env   # then fill in the database URLs
yarn server db:deploy
yarn dev
```

## Documentation

All docs are Markdown files in [`docs/`](docs/). They are served by the server at `/docs`:

- Local: http://localhost:3000/docs
- Live: https://firealert.plant-for-the-planet.org/docs

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).
