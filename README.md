# Muscle Anatomy Explorer

Pick a muscle on a 3D anatomical model, or pick an exercise to see what it works.

```sh
npm install
npm run dev
npm run check   # every muscle mesh maps to exactly one entry; no broken references
npm run build
```

- `src/data/muscles.js`: muscle text and which model meshes each one covers
- `src/data/exercises.js`: primary and assisting muscles per exercise

## Licence and credits

| What | Licence |
| --- | --- |
| Code, and the muscle and exercise text | [MIT](LICENSE.md) |
| 3D model in `public/models/` | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

The model is used unmodified:

> Écorché (github.com/Charleeh/ecorche), CC BY-SA 4.0. Based on BodyParts3D, © The Database Center for Life Science, CC BY 4.0, and Z-Anatomy by Gauthier Kervyn, CC BY-SA 4.0.

- BodyParts3D, © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
- [Z-Anatomy](https://www.z-anatomy.com/), the libre 3D atlas of anatomy, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

If you reuse the model:

- Keep the on-screen credit.
- Share changed meshes, and pictures or videos of the model, under CC BY-SA 4.0 with the same credits.
- Z-Anatomy asks that apps built around its model share their code.
- Z-Anatomy states that what it shares from 2027 is non-commercial (CC BY-NC-SA 4.0). Check the terms before updating the model.

Full credits and the list of changes made to the source data are in [ATTRIBUTION.md](public/models/ATTRIBUTION.md).

For learning only. Not medical advice.
