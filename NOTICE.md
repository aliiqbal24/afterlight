## Forecast data

The grid slices in `site/sun.js` and `site/reference.js` adapt [Ørpheus AI / orpheus-zeus, Bittensor Subnet Zeus Archive Dataset](https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts) under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changes include spatial selection, local-time alignment, negative-value clipping, rounding and format conversion. Derived data and forecast visualisations in the examples remain CC BY-SA 4.0. Each snapshot contains the original file links.

## Observations

[NOAA Global Monitoring Laboratory, SURFRAD](https://gml.noaa.gov/grad/surfrad/), December 2026. The derived station data exclude incomplete days and negative noise. The underlying source files are linked directly in `site/stations.js`. NOAA has not evaluated this planner.

## Fonts

Bundled Latin variable fonts DM Sans and Fraunces from Fontsource are covered by the SIL Open Font License. The full files are in [DM Sans](site/fonts/dm-sans-LICENSE.txt) and [Fraunces](site/fonts/fraunces-LICENSE.txt).

## Model and examples

[Affine-I-9B](https://huggingface.co/affine-sn120/Affine-I-9B) by the Affine Foundation and SN120 miners, MIT. [Q4_K_M conversion](https://huggingface.co/mradermacher/Affine-I-9B-GGUF/tree/113b96c43e01f56a70f287094cd532447c21d94d) by mradermacher. The three fictional field notes were run through the pinned conversion with the official llama.cpp CPU runtime. The browser retains their outputs for reproducibility. No model weights or runtime binaries are redistributed.
