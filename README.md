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

## Recovery and logging

Switch from **Explore** to **Recovery** to see which muscles are still recovering from your workouts. Muscles are grey until you log something, then shaded by the estimated time left: rose (up to 24 h), red (up to 48 h) or dark crimson (over 48 h). The **Still recovering** list says the same in words, and selecting a muscle shows which sessions caused its colour.

Each set counts fully for an exercise's main muscles and half for its assisting ones, and that load halves every 24 hours, up to a cap of 8. An activity the app does not list counts by its effort (light, moderate or hard adds 2, 4 or 8), not its sets. Reps and weight are saved but do not change the colour. These are estimates chosen for this app, not measurements of your body, and grey does not mean safe: only that nothing logged is still counting.

Logging works only in the app you [run yourself](#run-it). The [live demo](https://anatomy-app-ten.vercel.app/#recovery) shows made-up sample workouts and cannot be changed.

| To log a workout | Do this |
| --- | --- |
| By hand | Press **Add workout** |
| With Claude Desktop, on the same computer | [Install the extension](#claude-desktop-extension), attach a photo of the workout to a chat and check what it read before you OK it |
| With Claude Code, on the same computer | Open it in this folder, give it a photo of the workout and check what it read before you OK it. It follows [docs/logging-workouts.md](docs/logging-workouts.md) |
| With an assistant that cannot reach the app | Press **Copy instructions**, give it that text and the photo, and put its reply into **Paste JSON** |

**History** lists every workout, to edit or delete.

### Claude Desktop extension

It lets a Claude Desktop chat read your exercise names and saved workouts, add a workout and edit one, for example to correct its time. It only calls the app's local API, so the app must be running: it cannot start it. Deleting stays in the app.

1. Build the package from this folder. It makes `anatomy-app.mcpb`.

   ```sh
   cd extension
   npm install
   npx @anthropic-ai/mcpb@2.1.2 pack . ../anatomy-app.mcpb
   cd ..
   ```

2. In Claude Desktop, open **Settings → Extensions → Advanced settings → Install Extension…** and choose that file.
3. Start the app with `npm run dev`, then ask a chat to log a workout.

Leave Claude Desktop asking before each **Add workout** and **Edit workout**, rather than always allowing them. It is a second check that nothing is saved or changed before your OK. An edit cannot be undone from the app. If you run the app on another port, change the extension's **App address** to match.

After changing the extension, raise the `version` in `extension/manifest.json`, build the package again and reinstall it.

## Your workout data

Workouts are saved in one file on your computer, `~/.anatomy-app/workouts.json`, outside this folder. Copy it to back it up, or delete it to erase everything. If the app cannot read it, it says so and leaves it unchanged.

To use another file, for trying things out, set `ANATOMY_DATA_FILE`. Give that copy another port too, since your normal app holds 5173:

```sh
ANATOMY_DATA_FILE=/tmp/workouts.json npm run dev -- --port 5180
```

The app runs at `http://127.0.0.1:5173`, and only this computer can reach it. It does not start if that port is taken, so that an assistant never sends a workout to the wrong server.

## Shortcuts and links

| Key | Does |
| --- | --- |
| <kbd>/</kbd> | Search |
| <kbd>Esc</kbd> | Close the search, menu or form, then clear the selection |

The selection is part of the address, so you can bookmark or share it: as in [`#muscle/lats`](https://anatomy-app-ten.vercel.app/#muscle/lats) or [`#exercise/squat`](https://anatomy-app-ten.vercel.app/#exercise/squat). Back and Forward work too. The Recovery view is at [`#recovery`](https://anatomy-app-ten.vercel.app/#recovery), and neither your workouts nor the muscle you select there goes into the address.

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
| `npm run dev` | Start the app and its local API |
| `npm run check` | Check the muscle and bone data against the model, and run the tests |
| `npm run build` | Build the static site into `dist/` |

## Release it

The [live demo](https://anatomy-app-ten.vercel.app) is hosted on Vercel, which is connected to this repository: **every push to `main` deploys to production.** There is no separate deploy step.

1. Make the change on a branch.
2. Run `npm run check` and `npm run build`. Both must pass.
3. For anything you can see, try it in `npm run dev`, with [another data file](#your-workout-data) if you log anything.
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

Built with [React](https://react.dev/), [three.js](https://threejs.org/), [React Three Fiber](https://r3f.docs.pmnd.rs/), [Tailwind CSS](https://tailwindcss.com/) and [Vite](https://vite.dev/). The built site is static, with no backend. Under `npm run dev`, a small [local API](docs/logging-workouts.md#api) saves your workouts.

| Path | What's there |
| --- | --- |
| `src/data/muscles.js` | Muscle text, and which model meshes each muscle covers |
| `src/data/exercises.js` | Main and assisting muscles for each exercise |
| `src/data/bones.js` | Which bone meshes make up each bone you can select |
| `src/data/attachments.js` | Which bones the shoulder muscles attach to, with sources |
| `src/data/selection.js` | What is selected, and how it is written in the address |
| `src/components/` | The 3D viewer, the list and the detail panel |
| `src/recovery/` | The Recovery view, its forms and the history |
| `src/workouts/` | The recovery model, name matching, validation and the demo's sample workouts |
| `server/` | The local API and the workout file |
| `extension/` | The Claude Desktop extension, with its own `package.json` |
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
