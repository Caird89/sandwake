<img src="logo-192.png" width="96" alt="">

# Sandwake

**[Open Sandwake](https://caird89.github.io/sandwake/)**

An app for HoMedics Drift sand tables, over Bluetooth. There is no account and no server, and what you make stays on your device.

<p align="center"><img src="art/kraken.jpg" width="420" alt="The Kraken design drawn in the sand"></p>

![The Designs, Message and Photo screens](art/screens.jpg)

<p align="center"><img src="art/photo.jpg" width="300" alt="A photo of a cat on one side, and the same cat as lines in sand on the other"></p>

- **180 designs** made for this table, and it plays the ones that came with it
- **Write a message in the sand**. Each letter gets the room it needs, in capitals, small letters or Cyrillic, or cut into a raised badge
- **Portraits:** choose a photo of up to four people and it draws their hair, eyes, nose, smile, hats and sunglasses, with a name underneath if you like. Or sculpted, like a bust lying under the sand. The photo never leaves your phone
- **Photos:** in any other photo it finds the main thing, a pet, a car or a cup, and draws its outline and strongest lines. Tap to choose something else, zoom, move it, then touch it up by hand
- **Draw** with your finger, rub lines out, and open your drawings and messages again to change them. Or make shapes from spirals, petals and curves
- **Quicker, with raked lines:** a third less time, with a background like a raked garden
- **Logo maker:** a flat logo or icon becomes clean grooves. Tap away what you do not want, add words underneath, or stand it on a raised badge
- **Light:** any colour, fading, breathing, a heartbeat, or following music
- **Evening:** dims the light, slows the ball and stops at bedtime
- **Ready by a set time:** a picture is drawn ahead of time and finished when you get up, when guests arrive or at midnight
- **Breathe** along with the lamp, and keep a **sand diary**
- **Playlists and random play** that can wait between pictures, so each one stays in the sand for a while
- **Tells you** when a picture gets stuck, or when the table stops by itself after 8 hours
- **Level the sand** when it has crept to the edge
- **Connects by itself on Windows**, with a small helper program from Settings
- **Draw live (experimental):** the table follows your finger in short pieces, starting some seconds behind
- **Which way is up?** Match a picture to the sand and it tells you how far your table is turned. It can turn the pictures already on the table too
- **Phone and computer together:** both keep the same pictures, messages and diary through one file in a folder you already share
- **Pattern files** (`.thr`) and SVG line drawings, chosen or from a link: paste one, or open Sandwake with `#add=` and the link

## Use it

1. Open the link in Chrome on Android, or in Chrome on a computer that has Bluetooth. Safari cannot use Bluetooth.
2. Close any other app that is connected to the table.
3. Tap Connect and pick your table.
4. To install it, open the Chrome menu and choose Add to Home screen.

It is made and tested on the 16 inch ST-300. Other sizes may work but have not been tried. Unofficial, and not connected with HoMedics.

## Files

| File | What it does |
| --- | --- |
| `js/words.js` | The messages the table understands, and reading what it says |
| `js/deck.js` | The Bluetooth link, uploads, light and playlists |
| `js/route.js` | From a drawing to the points the ball follows |
| `js/shapes.js` | Shapes, line art and photos |
| `js/letters.js` | Messages in sand, and the simulated sand |
| `js/trace.js` | The logo maker: from a flat picture to lines |
| `js/photo.js` | From a photo to bold lines |
| `js/portrait.js` | From a photo of people to a portrait |
| `js/relief.js` | The same people as a shape the rows rise over |
| `js/subject.js` | The main thing in a photo, and its outline |
| `face/` | Google's MediaPipe, which finds faces and things (Apache 2.0) |
| `js/live.js` | Drawing live |
| `js/helper.js` | The link through the helper program, for computers |
| `helper/` | That program (Python) and its installer for Windows |
| `js/keep.js` | What is kept on the phone, backup and restore |
| `js/app.js` | The screens |
| `gallery/` | Designs made for this app: points the ball follows (`.thr`), or lines that the app rakes itself (`.json`) |

Put the folder on any https address and open it. There is nothing to build.

## Made by others

- `fonts/`: Comic Relief, SIL Open Font License 1.1.
- `art/photo.jpg`: from Chelsea the cat by Stéfan van der Walt, CC0.
- `js/photo.js` follows the coherent line drawing method of Kang, Lee and Chui (2007).
- `sounds/heart-stethoscope.wav`: from a recording by Benboncan on Freesound (62912), cut and filtered, CC BY 3.0.
- `sounds/heart-close.wav`: BigSoundBank 0218, CC0.
