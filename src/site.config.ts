import type { RouteName, TransitionStyle } from './lib/types';

/** Everything you are likely to change lives here. */
export const site = {
  name: 'Perspective2077',
  /** 3D models, made by the scripts in tools/. A gzipped base64 .json copy works too. */
  watcher: 'models/watcher.glb',
  netrunner: 'models/netrunner.glb',
  pianist: 'models/pianist.glb',
  /** What the pianist's fingers play: the real notes of each built-in tape. */
  notes: 'audio/notes.json',
  /** What only the first prototype uses: the android, the person at the wall, and the faces and hands in it. */
  prototype1: { android: 'models/android.glb', walker: 'models/walker.glb', shapes: 'models/shapes.json' },
  /** Empty = the built-in synthesised sound. Put a file you own here (say 'audio/wall.mp3') to loop that at the wall instead. */
  wallSound: '',
  links: {
    kofi: 'https://ko-fi.com/perspective2077',
    github: { label: 'Perspective2077', url: 'https://github.com/Perspective2077' },
    discord: { label: 'Perspective2077', id: '788593763722854440', url: 'https://discord.com/users/788593763722854440' },
  },
  donate: {
    /** Replace public/img/donate-qr.svg with your real payment QR, or point this at another file. */
    qr: 'img/donate-qr.svg',
    currency: { code: 'INR', symbol: '₹', min: 50, max: 5000, step: 50, start: 500 },
    /** Your server route that creates a Razorpay order. Empty = demo mode. The secret key stays on the server. */
    orderEndpoint: '',
    /** Publishable key id only (rzp_test_…). Never put the key secret here. */
    razorpayKeyId: 'rzp_test_REPLACE_ME',
  },
  contact: {
    /** Free key from web3forms.com. While it is the placeholder the form runs as a demo and sends nothing. */
    web3formsKey: 'YOUR_WEB3FORMS_ACCESS_KEY',
    endpoint: 'https://api.web3forms.com/submit',
  },
  /** Which transition each route uses when the footer switch is on "Mix". */
  transitions: { me: 'glitch', 'more-me': 'crt', donate: 'network', contact: 'network', '404': 'glitch' } as Record<RouteName, TransitionStyle>,
};
