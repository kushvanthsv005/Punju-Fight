# PUNJU FIGHT art and sound

## Original and generated work

All playable creatures and props are fictional. No animal-fighting footage, sampled songs, commercial game assets or external asset URLs are used.

- `frontend/src/model.ts` is the model source. It builds indexed meshes with colored feather vanes, curved sickles, tapered neck feathers, comb, eyes, individual feet, articulated wings and fantasy props. Shape and palette parameters come from `frontend/src/catalog.json`. These runtime models have no external GLB dependency.
- `frontend/src/Scene.tsx` generates the arena, bamboo, pennants, kites, seeded dirt and rangoli texture, lighting, camera, particle effects and poses. The cheering spectators and distant village in Godavari are painted scenery. `public/r0.webp` through `r19.webp` were rendered from the same models. With the Vite development server running on port 5173 and Playwright installed, run `python ../docs/portraits.py` inside frontend to regenerate them.
- The Festival update retains the original models, palette, arena art, portraits and crowd sample. `frontend/src/motion.ts` poses the articulated groups. `Effects.tsx` creates reusable GPU geometry for the colored strokes, particles, barriers and glow. The Low option reduces mesh segments, including along each feather. `signatures.json` defines the original character-specific cues. The short sweeps in `game.ts` are synthesized in Web Audio, with one base frequency per signature. These additions use no external animation packs, soundtrack or extra JavaScript libraries.
- The eight stage designs use original geometry and shaders in `frontend/src/landscape.ts`, instanced weather in `Weather.tsx` and textures drawn in `Scene.tsx`. The preview images are 960 × 540 renders of the game scenes. Run `python docs/postcards.py` from the root with Vite on 5173. Copy the eight generated venue JPEGs from previews to frontend/public and rebuild. Arena ambiences are filtered noise with custom envelopes generated in Web Audio.
- The welcome illustration and the distant village scene in `frontend/public` were generated for this project with OpenAI image generation and encoded as WebP. The festival crowd effect was generated with Sound and encoded as MP3. Other short game effects use original Web Audio envelopes. No soundtrack is bundled.
- The generated media are included for use and modification in this game under the applicable service terms. No exclusive rights in generated imagery or audio are claimed. You may use, modify and redistribute the original procedural asset code and handmade SVG in your game. Third-party rights remain with their owners.
- Barlow, Barlow Condensed and Noto Sans Telugu are bundled through Fontsource under SIL OFL 1.1. Lucide icons are supplied under the package's ISC and related notices. Three.js, React and React Three Fiber are MIT licensed. See the license texts in `docs/licenses` and the locked dependency list.

## Regional color references

These are character names. Reports differ by locality. We use selected visual cues and make no claim that this roster is a biological classification. The game economy, rarities, abilities, equipment and all battle rules are inventions.

- [NTV Telugu, regional color names](https://ntvtelugu.com/top-story/do-you-know-what-is-called-pandem-kollu-118209.html) informed Dega red, dark Kaki, gold on Nemali wings, white Setuva, black-necked Savala, light brown and black on pale Pingala, and a dark multicolored Kokkirayi.
- [TV9 Telugu, harvest festival terminology](https://tv9telugu.com/human-interest/do-you-know-what-is-the-significance-of-pandem-kollu-and-history-in-telugu-1116233.html) describes a light and blue Nemali variant. The design uses both the blue and gold interpretations across the family.
- [TV9 Telugu, color examples](https://tv9telugu.com/andhra-pradesh/andhra-pradesh-ahead-of-cock-fights-on-sankranti-festival-roosters-get-viagra-dose-for-strength-1153376.html) informed the honey palette used for Rasangi, a creative spelling and design association.
- Compound names, Kakkera variants, Hamsa, alternate Telugu spellings, accent colors and all silhouettes are art direction. No appearance was inferred from prices or performance.
