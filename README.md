<div align="center">

# Muscle Anatomy Explorer

**Pick a muscle or an exercise and see it on a 3D body.**

43 muscles · 50 exercises · runs in the browser

### [▶ Try the live demo](https://anatomy-app-ten.vercel.app)

<a href="https://anatomy-app-ten.vercel.app/#exercise/squat"><img src="docs/images/hero.webp" width="100%" alt="The body turning full circle with the Squat selected: quadriceps and glutes in orange, assisting muscles in yellow, everything else see-through"></a>

<sub>3D model: <a href="https://github.com/Charleeh/ecorche">Écorché</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. See <a href="#licence-and-credits">licence and credits</a>.</sub>

</div>

## What you can do

- **Pick an exercise** to see the main muscles in orange and the assisting ones in yellow, as with the Squat above.
- **Pick a muscle**, from the list or straight off the model.
- **Turn the body** by dragging, zoom in, or jump to the front, side or back.
- **Search** muscles and exercises by name.
- **Compare structures.** Press **+** to add muscles to the selection and **Hide other muscles** to see just those on the skeleton. With the others hidden, tap a bone to add it too.

### Learn what a muscle does

Each muscle has its anatomical name, its job, the exercises that train it and the muscles that oppose it. Most also list common problems and how to look after them.

<img src="docs/images/muscle.webp" width="100%" alt="The chest selected and highlighted in orange, with a side panel describing the pectoralis major and listing exercises such as Bench Press and Incline Press">

### See what's underneath

Select a deep muscle and whatever covers it turns see-through.

<img src="docs/images/deep-muscle.webp" width="100%" alt="A back view with the rhomboids in orange, visible between the shoulder blades through the faded outer muscles">

### Peel back the layers

Switch between all the muscles, only the deep ones, and the bare skeleton.

<div align="center">
  <img src="docs/images/layer-muscles.webp" width="30%" alt="The whole body with all its muscles">
  <img src="docs/images/layer-deep.webp" width="30%" alt="The skeleton with only the deep muscles">
  <img src="docs/images/layer-skeleton.webp" width="30%" alt="The bare skeleton">
</div>

### Use it on your phone

<div align="center">
  <img src="docs/images/phone-detail.webp" width="42%" alt="Phone view of the Pull-Up, with the lats in orange and a details sheet below the body">
  &nbsp;&nbsp;
  <img src="docs/images/phone-browse.webp" width="42%" alt="Phone view with the muscle list open in a drawer">
</div>

## Shortcuts and links

| Key | Does |
| --- | --- |
| <kbd>/</kbd> | Search |
| <kbd>Esc</kbd> | Close the search or menu, then clear the selection |

The selection is part of the address, so you can bookmark or share it: as in [`#muscle/lats`](https://anatomy-app-ten.vercel.app/#muscle/lats) or [`#exercise/squat`](https://anatomy-app-ten.vercel.app/#exercise/squat). Back and Forward work too.

## Run it

Needs Node.js 20.19+ or 22.12+.

```sh
git clone https://github.com/btalloju/anatomy-app.git
cd anatomy-app
npm install
npm run dev
```

| Command | Does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run check` | Check the muscle and bone data against the model, and run the tests |
| `npm run build` | Build the static site into `dist/` |

## Release it

The [live demo](https://anatomy-app-ten.vercel.app) is hosted on Vercel, which is connected to this repository: **every push to `main` deploys to production.** There is no separate deploy step.

1. Make the change on a branch.
2. Run `npm run check` and `npm run build`. Both must pass.
3. For anything you can see, try it in `npm run dev`.
4. Merge into `main` and push:

   ```sh
   git switch main
   git pull --ff-only
   git merge --ff-only <branch>
   git push
   git branch -d <branch>
   ```

5. Wait for the Vercel check on the pushed commit to pass, then try the change on the live demo.

If a release breaks the demo, `git revert` the commit and push.

## How it's put together

Built with [React](https://react.dev/), [three.js](https://threejs.org/), [React Three Fiber](https://r3f.docs.pmnd.rs/), [Tailwind CSS](https://tailwindcss.com/) and [Vite](https://vite.dev/). There is no backend.

| Path | What's there |
| --- | --- |
| `src/data/muscles.js` | Muscle text, and which model meshes each muscle covers |
| `src/data/exercises.js` | Main and assisting muscles for each exercise |
| `src/data/bones.js` | Which bone meshes make up each bone you can select |
| `src/data/attachments.js` | Which bones the shoulder muscles attach to, with sources |
| `src/data/selection.js` | What is selected, and how it is written in the address |
| `src/components/` | The 3D viewer, the list and the detail panel |
| `public/models/` | The 3D model, the added foot muscles and their credits |

## Licence and credits

| What | Licence |
| --- | --- |
| Code, and the muscle and exercise text | [MIT](LICENSE.md) |
| 3D model in `public/models/`, and the pictures of it in `docs/images/` | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

The main model is used unmodified:

> Écorché (github.com/Charleeh/ecorche), CC BY-SA 4.0. Based on BodyParts3D, © The Database Center for Life Science, CC BY 4.0, and Z-Anatomy by Gauthier Kervyn, CC BY-SA 4.0.

- BodyParts3D, © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
- [Z-Anatomy](https://www.z-anatomy.com/), the libre 3D atlas of anatomy, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

Three foot muscles it lacks are in a second file, `foot-muscles.glb`, made from BodyParts3D release 3.0 and shared under CC BY-SA 4.0. `scripts/build-foot-model.mjs` builds it.

If you reuse the model:

- Keep the on-screen credit.
- Share changed meshes, and pictures or videos of the model, under CC BY-SA 4.0 with the same credits.
- Z-Anatomy asks that apps built around its model share their code.
- Z-Anatomy states that what it shares from 2027 is non-commercial (CC BY-NC-SA 4.0). Check the terms before updating the model.

Full credits and the list of changes made to the source data are in [ATTRIBUTION.md](public/models/ATTRIBUTION.md).

**For learning only. Not medical advice.**
