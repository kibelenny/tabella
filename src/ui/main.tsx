import { render } from 'preact';
import { loadDraft } from '../core/draft';
import { send } from '../core/send';
import { App } from './App';
import './styles.css';

// Lets end-to-end tests check what reaches the server without going through the UI.
if (import.meta.env.MODE === 'test') Object.assign(globalThis, { __send: send });

const draft = await loadDraft();
render(<App initial={draft} />, document.getElementById('app')!);
