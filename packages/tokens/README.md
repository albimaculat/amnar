# @amnar/tokens (private)

Design tokens for the Amnar apps, in one Tailwind 4 `@theme` file (`theme.css`): colors, radii and
font stacks. The desktop app imports it in Tailwind, the mobile app in Uniwind. Not published to
npm.

Never invent a color in an app: add a token here. `apps/mobile/src/components/theme.ts` mirrors a
few values for props that cannot take a class (SVG strokes, native header options).
