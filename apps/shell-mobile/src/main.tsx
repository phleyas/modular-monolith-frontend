import { defineCustomElements } from '@ionic/core/loader';
import { render } from '@solidjs/web';
import { App } from './app/app';
import './styles.css';

defineCustomElements();

render(() => <App />, document.getElementById('root') as HTMLElement);
