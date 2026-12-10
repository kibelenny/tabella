import { render } from 'preact';
import { send } from '../core/send';

// Lets end-to-end tests check what reaches the server without going through the UI.
if (import.meta.env.MODE === 'test') Object.assign(globalThis, { __send: send });

render(<p>mini-postman</p>, document.getElementById('app')!);
