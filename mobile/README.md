# ⚡ BroOS Mobile (Android & iOS)

A high-performance, real-time cross-platform mobile application for **BroOS** built with **React Native** and **Expo SDK 58**.

---

## 📱 Features

- **BroNet & Presence Synchronization:** Real-time room presence tracking via Socket.IO, active user counters, custom status badges, and haptic "I'm Here ❤️" heartbeats.
- **Real-Time Vector Canvas (`DRAW.exe`):** Touch-based collaborative drawing using `react-native-svg` and `PanResponder`. Features resolution-independent normalized coordinate math $(x / W, y / H)$ so mobile users and desktop web users draw on the same canvas in real-time with zero distortion.
- **Collaborative Chat (`CHAT.exe`):** Full-duplex messaging with timestamps, sender tags, auto-scroll, and photo attachments via device camera or photo library.
- **Distributed Ledger (`LEDGER.exe`):** Real-time expense tracker with equal/custom split logic, pairwise net debt calculation, and one-tap debt settlement.
- **Encrypted Vault (`SECRET.exe`):** PIN-protected encrypted notes and secret store.
- **Photo Memories (`MEMORIES.exe`):** Room photo gallery with direct camera and camera roll integration.
- **Achievements (`ACHIEVEMENTS.exe`):** Interactive room milestones and custom achievement creator.
- **Live Drops Feed (`BroWall` & `DROP.exe`):** Real-time feed of room drops, alert pings, and presence updates with full-screen media inspection.
- **Media Sync (`SYNC.exe`):** Synchronized video playback status indicator.
- **Dynamic Server Switcher (`SERVER.cfg`):** In-app configuration modal allowing instant switching between local Wi-Fi LAN IP, Android Emulator loopback (`10.0.2.2`), and deployed production backends with live ping testing.

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js:** v18+
- **Expo Go App:** Install "Expo Go" on your physical Android phone (Google Play) or iPhone (App Store).

### 2. Start the Backend
Make sure the BroOS backend server is running:
```bash
cd backend
npm run dev
```

### 3. Start the Mobile Development Server
In a separate terminal:
```bash
cd mobile
npm start
```

### 4. Running on Your Device
- **Physical Phone (Android or iOS):**
  1. Open the Expo Go app.
  2. Scan the QR code displayed in your terminal.
  3. Ensure your phone is connected to the same Wi-Fi network as your computer.
  4. In the app, tap the **SERVER** badge on the login screen or in the APPS drawer and enter your computer's local LAN IP (e.g. `http://192.168.1.50:5000`).

- **Android Emulator:**
  ```bash
  npm run android
  ```
  *(Default server URL `http://10.0.2.2:5000` automatically targets your host machine).*

- **iOS Simulator (macOS only):**
  ```bash
  npm run ios
  ```
  *(Default server URL `http://localhost:5000` connects directly).*

---

## 📁 Project Architecture

```
mobile/
├── App.js                     # Root entry point & view switcher
├── app.json                   # Expo configuration & native permissions
├── assets/                    # App icons & adaptive launcher graphics
└── src/
    ├── context/
    │   ├── AuthContext.js     # User session, JWT tokens, persistent room state
    │   └── SocketContext.js   # Full-duplex Socket.IO connection & presence
    ├── services/
    │   └── api.js             # REST API client & server URL storage
    ├── theme/
    │   └── colors.js          # Cyberpunk neon palette & styling tokens
    ├── components/
    │   ├── common/
    │   │   ├── CyberButton.js       # Haptic-enabled neon buttons
    │   │   ├── CyberCard.js         # Glassmorphism panels
    │   │   ├── ImageViewerModal.js  # Fullscreen image viewer
    │   │   └── ServerConfigModal.js # Live backend IP / URL switcher
    │   ├── modals/
    │   │   ├── DropModal.js         # Camera & photo drop composer
    │   │   ├── PingModal.js         # Audio & haptic ping alerts
    │   │   └── AppDrawerModal.js    # Quick-launch app drawer
    │   └── apps/
    │       ├── ChatApp.js           # Real-time CHAT.exe
    │       ├── DrawApp.js           # Vector canvas DRAW.exe
    │       ├── LedgerApp.js         # Debt settlement LEDGER.exe
    │       ├── SecretApp.js         # Encrypted SECRET.exe
    │       ├── MemoriesApp.js       # Photo album MEMORIES.exe
    │       ├── AchievementsApp.js   # Trophies ACHIEVEMENTS.exe
    │       └── SyncApp.js           # Video sync SYNC.exe
    └── screens/
        ├── AuthScreen.js            # Login / Register terminal
        ├── DashboardScreen.js       # Rooms list & room creator
        └── RoomScreen.js            # BroOS mobile desktop & BroWall feed
```

---

## 🛠 Standalone App Builds (APK / IPA)

To build standalone binary installers for Android (`.apk` or `.aab`) and iOS (`.ipa`):

```bash
# Install EAS CLI
npm install -g eas-cli

# Configure EAS build
eas build:configure

# Build Android APK for testing
eas build -p android --profile preview

# Build iOS app for TestFlight or ad-hoc distribution
eas build -p ios --profile preview
```

