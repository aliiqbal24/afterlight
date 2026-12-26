# Afterlight

A solar cinema planner for small projection crews. Set a battery, solar panel and show length. Compare five nights, see the minimum morning charge for a difficult date, and print a one-page plan. [Affine SN120](https://huggingface.co/affine-sn120/Affine-I-9B) reads the gear note and [Zeus SN18](https://github.com/Orpheus-AI/Zeus) provides every solar forecast.

[Launch the planner](https://aliiqbal24.github.io/afterlight/) · [78-second tour](https://aliiqbal24.github.io/afterlight/tour.html) · [Crew sheet](examples/Monday.pdf) · [Field observations and decisions](examples/NOAA-default-kit.csv)

![Afterlight with a five-night solar forecast for Los Angeles](examples/planner.png)

## Run in 10 seconds

Open `site/index.html` in a browser. All data, typography and graphics ship locally. No package install, external API request, account or wallet. To serve the same files over loopback, use `python3 -m http.server 8000 --bind 127.0.0.1 --directory site` and visit [localhost](http://127.0.0.1:8000/).

1. Open **Kit notes**. The Library van example selects 110 W measured at the battery, despite a 300 W outlet rating. Review and apply it. Courtyard gives a battery rating in Ah with no voltage, so applying the kit is disabled. Choose Hillside and apply to return to the original kit.
2. With the original snapshot, Los Angeles offers **116 minutes on Sunday** for a 102-minute movie. Select Monday.
3. Look at the battery budget. The latest run alone offers 136 minutes. Three successive solar forecasts disagree. The cautious estimate gives **81 minutes** after a cloud allowance.
4. Press **Try 20%**. Precharging the 540 Wh battery from 10% to 20% adds 54 Wh. That makes Monday a tight fit, with just 2 Wh beyond the configured reserve. Verify the charge at the venue.
5. Print the sheet, then reset. Open the field check, inspect the historical decisions and download the CSV. Change the cloud buffer from 20% to 8% to see how many missed nights the crew recovers and at what cost.

The snapshot covers December 27–31, 2026. This is an archive replay for consistent review. The optional importer below can refresh it. The archive arrives around a week after issuance, so all three runs are long-range estimates. These are independent day-trip scenarios with the same starting charge each morning.

## How the two subnets fit together

### SN120 · read the equipment note locally

[Affine-I-9B](https://huggingface.co/affine-sn120/Affine-I-9B) is an open model trained by Bittensor subnet 120 miners. It reads a messy English booking note and selects the panel, battery, initial charge, measured total draw and show length. A constrained JSON schema offers only matching source strings or an abstention. The model has to distinguish watts consumed from rated output. The browser checks the evidence, units, bounds and slider increments. Reviewers must approve a complete kit before any values change. A model can still choose the wrong quantity.

The static app includes **three actual saved model responses** from the fictional notes in [notes/](notes/). It can also open a local JSON result. The optional Python studio runs a fresh inference for a new note. Only this mode offers **Paste own note**. Raw text stays on the local computer. The runtime uses a temporary prompt file and no tools or network inference.

![Live local Affine extraction of a new note](examples/Affine.png)

#### Try a new note

Download the [pinned Q4_K_M model file](https://huggingface.co/mradermacher/Affine-I-9B-GGUF/resolve/113b96c43e01f56a70f287094cd532447c21d94d/Affine-I-9B.Q4_K_M.gguf) once. It is 5.69 GB. Install the official [llama.cpp b13368](https://github.com/ggml-org/llama.cpp/releases/tag/b13368) CLI, the build tested on Linux x86-64, and put `llama-completion` on PATH. Use Python 3.11+. The launcher checks the model's published file digest. For a binary outside PATH, add `--bin /path/to/llama-completion`.

```sh
python tools/studio.py --model /path/to/Affine-I-9B.Q4_K_M.gguf
```

Visit [the local studio](http://127.0.0.1:8177/), choose Kit notes and Paste own note. Paste the [Hillside example](notes/01-hillside.txt), then try changing its measured wattage or removing the Wh value. For this demo, the first note took about 9.2 seconds on a Ryzen 9 9900X with eight CPU threads, no GPU layers. Inference times vary. Stop the server with Ctrl+C.

The CLI supports a single result or rebuilding the saved examples.

```sh
python tools/intake.py --model /path/to/Affine-I-9B.Q4_K_M.gguf --note notes/02-library.txt > kit.json
python tools/intake.py --model /path/to/Affine-I-9B.Q4_K_M.gguf --examples > regenerated.js
```

Use short notes with explicit integer W, Wh, %, and min or minutes. The kit reader intentionally rejects unsuitable units and out-of-range slider values. Manual entry remains available. The public static page uses no server and loads no model weights. Both modes feed exactly the same solar and battery code.

### SN18 · turn a forecast into a screening plan

SN18 ranks weather forecasts produced by competing miners. Its operator publishes [the Zeus archive](https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts) on a delay. Afterlight reads three successive rank-one outputs for each local day. No conventional weather service fills missing forecasts.

The Python importer reads the actual NetCDF/HDF5 arrays. It checks the rank, issue time, temporal axis, grid dimensions and value ranges before writing a compact browser snapshot. Three 1.5 GB global files yield roughly 40 KB of selected values and source metadata. Each source log links back to the original file. Public miner identifiers and block metadata are retained from the archive headers. The planner does not independently verify on-chain results.

- [Solar converter](https://github.com/Orpheus-AI/Zeus/blob/main/zeus/data/converter.py) defines the target in W/m². Zeus already converts ERA5 joules into hourly mean flux. We use the forecast timestamp as the end of each one-hour interval. A 24-hour sum gives Wh/m². Negative values are clamped to zero.
- For each venue we sample the nearest 0.25° grid cell and split the hourly sequence at local midnight. Fractional-hour offsets and clock changes within the selected window are unsupported. Use an IANA zone with a constant whole-hour offset for all five dates.
- The cautious run is the lowest **daily total**, never a splice of different hours. The weather allowance is user-adjustable. Repeated runs can share miners. Their range is descriptive, with no claim of statistical independence or probability calibration.

## Energy model

```text
harvest Wh = daily Wh/m² / 1000 × panel W × (1 − loss) × (1 − cloud buffer)
stored Wh  = min(capacity Wh, capacity Wh × start fraction + harvest Wh)
usable Wh  = max(0, stored Wh − capacity Wh × reserve fraction)
minutes    = floor(60 × usable Wh / total battery-side W)
```

The latest-only comparison uses the newest run with no extra cloud allowance. Total draw includes the speaker and inverter. The calculator assumes an unshaded, horizontal panel, no daytime load and a show after dark. Include setup and credits. It ignores battery aging, clipping at the input controller, local obstructions, snow and temperature. Check the hardware and actual charge before committing. The output estimates energy, with no claim about equipment compatibility or the weather at one exact plot.

## Independent retrospective

We compared forecasts issued December 2–4 at 12 UTC with [NOAA GML SURFRAD](https://gml.noaa.gov/grad/surfrad/) for December 12–16 at seven US ground stations. The code uses each station's local time and accounts for the [one-minute interval ending at each UTC timestamp](https://gml.noaa.gov/aftp/data/radiation/surfrad/Boulder_CO/README_SURFRAD.txt). Only QC-zero downwelling solar readings in the physical sanity range (−50, 1700) W/m² count. We clip negatives to zero. All 1,440 minutes must be present. **30 of 35 station days passed**. The station file names each input URL, retained minute count and excluded day.

The newest forecast averaged 525 Wh/m² absolute daily error. For the default kit, we tested the forecast's yes/no decision against the energy model driven by the measured irradiance, with no weather allowance on measured data.

| Rule | Predicted fits | False yes | Missed fits | Correct fits |
| --- | ---: | ---: | ---: | ---: |
| Latest forecast alone | 13 | 2 | 1 | 11 |
| Lowest of three with 20% buffer | 4 | 0 | 8 | 4 |

The cautious default trades away real opportunities. It reduces false promises in this small sample and gets fewer decisions right overall. A crew with a backup battery might prefer a smaller buffer. This comparison covers one winter week and seven US stations. It measures sunlight. Batteries and film runtimes are modelled.

## Rebuild or refresh

Only needed for a fresh archive, an extra location, or reproducibility. Use Python 3.11+ with `pip install -r requirements.txt` in a virtual environment. The public files are large. Budget approximately 4.5 GB per three-run window. The importer caches raw files in `.cache`.

```sh
python tools/snapshot.py                           # original five nights
python tools/snapshot.py --run latest              # latest available 12 UTC run and two preceding days
python tools/snapshot.py --run 2026121912 --extra Denver 39.7392 -104.9903 America/Denver
python tools/noaa.py                               # independent December observations
python tools/snapshot.py --audit                   # fixed December audit forecasts
node --test tests/check.cjs
```

The importer replaces only the relevant generated JS file on a successful run. A newer archive can be incomplete. In that case select the last available YYYYMMDD12 with all three rank-one files. Reopen the page after replacing a snapshot. The static app and Node tests need no network or Python. The December LA test skips automatically after refreshing to other dates.

## Pilot plan

Start with community cinemas that already rent small projector kits. Give a venue coordinator a printed plan and ask the projectionist to record expected and actual charge before each screening. A first ten-show pilot would measure completion, backup interventions, missed bookings and the charge error. If crews find value, kit lenders could pay for automatic venue refreshes and shared fleet profiles while the single-kit planner stays open. No partners or field trials are claimed.

## Credits and reuse

Original project built during the 2026 Bittensor Global Hackathon. Code and original vector art are MIT licensed. [Data and bundled font notices](NOTICE.md) cover separate licences. This project has no affiliation with NOAA or the forecast providers.
