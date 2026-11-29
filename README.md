# SnapCal — Free Photo Calorie & Weight Tracker PWA

A zero-cost, ad-free mobile Progressive Web App (PWA) using a **Hybrid Macro Ring + Smart Timeline** interface, **Gemini Flash** vision AI, and **Google Sheets** as your personal database (including optional daily weight logging and a live weight trend chart).

* **Live App (GitHub Pages):** `https://raaghav-ship-it.github.io/calorie-tracker/`

---

## Google Sheet Schema (4 Tabs)

Create a blank Google Sheet in Google Drive with these 4 tabs (Row 1 headers):

1. **`Meals`**:
   `ID` | `Date` | `Time` | `Meal_Type` | `Title` | `Food_Items` | `Calories` | `Protein_g` | `Carbs_g` | `Fat_g` | `Fiber_g` | `Notes`
2. **`Weight_Log`** *(optional daily weight + chart)*:
   `Date` | `Weight_kg` | `Goal_kg` | `Note`
3. **`Daily_Summary`**:
   `Date` | `Total_Calories` | `Target_Calories` | `Remaining_kcal` | `Protein_g` | `Carbs_g` | `Fat_g` | `Fiber_g` | `Meals_Logged`
4. **`Targets`**:
   Columns `Setting` | `Value` | `Unit_Notes`, with rows: `Daily_Calories` (`2000`), `Protein_Target` (`130`), `Carbs_Target` (`220`), `Fat_Target` (`65`), `Goal_Weight` (`72`), `Fiber_Target` (`30`).

---

## 3-Minute Setup (Live Gemini AI & Google Sheets Sync)

> **Want to test right away?** The app works immediately in **Demo Mode** with no API keys required. Follow the 3 steps below to enable live photo scanning and Google Sheets sync.

### Step 1 — Get a Free Gemini API Key
1. Open [Google AI Studio](https://aistudio.google.com/apikey) and click **Create API key**.
2. Copy the key (free-tier Flash usage costs ₹0/month).

### Step 2 — Deploy the Apps Script Backend
1. Open your Google Sheet and go to **Extensions → Apps Script**.
2. Replace the default code in `Code.gs` with [`apps-script/Code.gs`](./apps-script/Code.gs) and click **Save**.
3. Open **Project Settings** → **Script properties → Add script property**:
   * `GEMINI_API_KEY` = your Google AI Studio key
   * `APP_PIN` = any personal PIN (e.g. `2468`)
   * *(Optional)* `GEMINI_MODEL` = `gemini-3.8-flash` (default)
4. Click **Deploy → New deployment**:
   * Type: **Web app**
   * Execute as: **Me**
   * Who has access: **Anyone**
5. Authorize permissions when prompted and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

### Step 3 — Connect & Add to Phone Home Screen
1. Open the app → **Settings** tab → paste your **Apps Script Web App URL** and **APP_PIN** → tap **Save & Test Connection**.
2. **iOS (Safari):** Tap Share → **Add to Home Screen**.
3. **Android (Chrome):** Tap Menu (`⋮`) → **Install app** / **Add to Home screen**.

**Local preview:**
```bash
python3 -m http.server 8080
```
Then open `http://localhost:8080`.

---

## Project Structure

* `index.html` — Mobile PWA shell, composer bar, bottom navigation, and modal container
* `styles.css` — Responsive dark/light theme design system with safe-area padding
* `app.js` — Photo compression, Gemini/Demo meal analyzer, portion multipliers, interactive SVG Weight & Calorie charts, and Google Sheet sync
* `manifest.json` & `sw.js` — Installable PWA manifest and offline app-shell caching
* `icons/icon.svg` — Vector app icon
* `apps-script/Code.gs` — Google Apps Script bridge (`doGet` / `doPost`) keeping your `GEMINI_API_KEY` private on Google's servers
* `.github/workflows/deploy.yml` — Automated GitHub Pages deployment workflow
