# Feature plan: verifier-card-auto-zoom (2026-12-11)

## Request
"is it possible to auto zoom in fit it to the printed card? so it can get the whole details to it? so it will be also be handy to the inspector?" → "Yes, build it".

## Where
Verifier app `citypass/` (Expo SDK 58, expo-camera ~58.0.14), Scanner tab: after a CityPass QR is read, the same camera photographs the card for on-device text reading (`autoReadAndCheck`).

## Approach (expo-camera v58 docs: `zoom` 0..1 of the device max; barcode `bounds` in view coordinates)
1. The printed card is fixed: 57.07 x 85.6 design mm, QR code ~15 mm (16 mm tile incl. a 1-module quiet zone) at the bottom right. From the QR's on-screen box, estimate the card's on-screen box.
2. Scale wanted = how much bigger the card must look to fill the gold card guide (92%), capped so the zoomed card (zoom is about the view centre) stays inside the camera view.
3. Closed loop: the camera keeps reporting the QR while the card is read. Zoom changes in small steps; the first step measures how strongly this phone's zoom value enlarges the image, later steps use that measurement (phones map 0..1 very differently).
4. Stops when the card fills the guide (within 6%), at 3x magnification (digital zoom softens the photo), when the QR is lost, or after a time limit. Zoom only goes in; a card held too close still needs the inspector to pull back. Zoom resets to 0 for the next QR scan.
5. The first card photo waits for the fit (max 1.5 s); retries refit during the existing 0.8 s pause.

## Acceptance criteria
- **AC1** After a CityPass QR is read, the preview zooms in until the whole card fills the card guide, then the photos are taken.
- **AC2** It never zooms past 3x of the starting size, never zooms out below 0, and never zooms so far that the card would leave the camera view.
- **AC3** Works across phones with different zoom curves (measured response, not a fixed formula).
- **AC4** If the QR is lost or the fit takes too long, reading continues at the current zoom (no hang); the first photo waits at most 1.5 s.
- **AC5** Zoom returns to 0 when the card step ends, so the next QR scan starts wide.
- **AC6** Typed entry, unverified QR photos and other screens unchanged.
- **AC7** Verified on a real phone (the simulator has no camera): pending the user's device test.
