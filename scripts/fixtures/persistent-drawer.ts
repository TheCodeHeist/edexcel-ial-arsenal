import { mount } from 'svelte';
import PersistentDrawer from './persistent-drawer.svelte';
import '../../src/styles/tokens.css';
mount(PersistentDrawer, { target: document.body });
