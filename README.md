# Baseline Tennis

A clean, fast ATP and WTA scores app for iPhone and Android: https://jdonnelly84.github.io/baseline/ (open it on the phone and add it to the Home Screen). It updates itself.

- `docs/` is the app (GitHub Pages).
- `cloud/` and `.github/workflows/model.yml` run every three hours on GitHub's free runners. They rate every player from results since 2022, predict who plays each tournament and who wins it, and read team events and exhibitions (United Cup, Davis Cup, Billie Jean King Cup, Laver Cup, UTS, Six Kings Slam and others). The results go to the `model` branch.
- The `data` branch holds the latest ATP draws, order of play and rankings.
- `Baseline.js` is the version for the free [Scriptable](https://scriptable.app) app. It checks for updates every 6 hours.

Sources: ATP, WTA, ESPN and Wikipedia (CC BY-SA). Not affiliated with any of them.
