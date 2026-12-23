# syedraihanali.me

The portfolio of **Syed Raihan Ali**, a Flutter and full-stack developer in Dhaka, Bangladesh, with six production apps on the App Store and Google Play. Freelancing since September 2026, and open to full-time, remote and contract roles.

**Live:** <https://syedraihanali.me/>

![Syed Raihan Ali, Flutter and full-stack developer, next to a phone with six production apps on its home screen](assets/og-image.png)

## How it works

Plain text on the left, and on the right a phone that works.

- **Scroll**, and the phone opens the app you are reading about. **Tap an icon** to go straight to it.
- **Swipe left and right** on the phone for the screens of an app. **Swipe up from the bottom** to go home.
- The two widgets show live data: the weather in Dhaka and my GitHub activity. The dock has my contact links.
- **On a real phone** there is no picture of a phone. Your own phone shows the home screen, and a tab bar at the bottom takes you around.

The page itself is black and white. The only colour on it comes from the apps.

Flutter developers can look for `debugPaintSizeEnabled` in the footer, or open a page that doesn't exist.

## Live data

- **Dhaka:** the latest weather and air quality, and daily averages, from my open-source [Dhaka Environment Logger](https://github.com/syedraihanali/dhaka-environment-logger).
- **GitHub:** a year of contributions. Most of them are the logger committing its own readings, so the chart shows its part and mine separately.

Both fall back to a saved copy (`js/snapshot.js`) if a request fails.

## How it is built

Hand-written HTML, CSS and JavaScript modules. No framework, no build step, no dependencies.

| File | What it does |
|---|---|
| `index.html` | All the content, meta tags and JSON-LD |
| `css/style.css` | All the styles, light and dark |
| `js/phone.js` | The phone: opening apps, gestures, the notification |
| `js/projects.js` | The project list and its filter |
| `js/charts.js` | The two charts |
| `js/live.js`, `js/snapshot.js` | Dhaka and GitHub data, and the saved copy |
| `js/form.js` | The contact form |
| `js/theme.js` | Light and dark |
| `js/paint.js` | The debug switch in the footer |
| `js/util.js` | Small helpers, including the spring behind the movement |
| `js/main.js` | Connects everything |
| `404.html` | Page not found |

- **Reduced motion:** the phone changes apps without moving, and nothing starts by itself.
- **Without JavaScript** everything can still be read and used. The screenshots appear beside the text and the projects are open.
- **Keyboard and screen readers** reach everything, and both charts have a table behind them.
- **Printed** or saved as a PDF, the page becomes a short document on white paper.

The type is [Google Sans Flex](https://github.com/googlefonts/googlesans-flex) and [Google Sans Code](https://github.com/googlefonts/googlesans-code), under the SIL Open Font License (`assets/fonts/OFL.txt`).

## Run it locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. It has to be served like this, because browsers don't load JavaScript modules from a file.

## Change the content

Edit `index.html`.

- **An app** appears three times: as an `<article class="app">` with its text, as an icon in `.icons`, and as a `.win` with its screens on the phone. Its icon and screenshots (600 × 1300) are in `assets/img/apps/<id>/`. `data-tint` is the background behind the phone, for light and dark.
- **A project** is an `<li class="proj">`. `data-cat` sets its filters (`mobile`, `web`, `auto`).
- **The contact form** posts to Formspree through the form's `action`.

## Deploy

GitHub Pages serves the root of `main`. Push to `main` and the site updates.

## Contact

- Email: [syedraihanali65@gmail.com](mailto:syedraihanali65@gmail.com)
- LinkedIn: [in/syedraihanali](https://www.linkedin.com/in/syedraihanali/)
- GitHub: [@syedraihanali](https://github.com/syedraihanali)

## License

MIT for the code. The photo, app screenshots and text are © Syed Raihan Ali.
