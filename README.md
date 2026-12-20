# First Chair

A simple ski forecast for Android and iPhone. For each resort and day it says
three things: how much new snow, what the snow is like, and whether it is a
prime ski day. The numbers behind the verdict are one tap away.

Built with Expo (React Native). Weather comes from the free Open-Meteo API at
mid-mountain elevation; the verdict is a heuristic in `src/score.ts`.

```bash
npm install
npx expo start
```
