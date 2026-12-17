# Selective dielectric rim replacement

The full seven-panel experiment #42 failed the corner gate. Its best edge-objective candidate was partially ablated, circular p=2, regularization 4. Select only panels p3, p6 and p7, preserving the four other panel rim implementations. The selected panels disable the pseudo-element outlines and three decorative rim layers, replacing their old fitted rim with the two-sided dielectric interface. Other controls and layout are unchanged. Material coefficients are quantized to signed 8-bit steps offline and expanded as plain numeric parameters; there is no reference raster at runtime.

Fresh local Chromium reproduction of the quantized candidate: SSIM 0.9531585785 versus 0.9519931921; RGB MAE 2.84006288 versus 2.87470839. Official CI may differ. The existing global thresholds remain unchanged. This is a selective, per-material reconstruction, not full physical refraction or a generalized material fit.
