# type//test — typing speed lab

A customizable typing speed & accuracy test built with React + Vite.

## Features
- Customizable timer (15s / 30s / 60s / 120s, or any custom duration)
- Two content modes: simple words or professional paragraphs
- Live green/red character feedback as you type
- Live WPM and accuracy while the test runs
- Results screen: net WPM, raw WPM, accuracy, correct/incorrect character counts, words typed, and a WPM-over-time chart
- Dark / light mode toggle
- Fully responsive, keyboard-driven (Escape resets the test)

## Getting started

```bash
npm install
npm run dev
```

Then open the local URL Vite prints in the terminal (usually `http://localhost:5173`).

## Build for production

```bash
npm run build
npm run preview   # preview the production build locally
```

## Project structure

```
typing-test/
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── main.jsx        # React entry point
    ├── App.jsx         # renders <TypingTest />
    ├── TypingTest.jsx  # the entire typing test component
    └── index.css       # minimal global reset
```

## Requirements
- Node.js 18+ and npm
