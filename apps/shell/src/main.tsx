import { render } from '@solidjs/web';
import { App } from './app/app';
import { Router } from './app/app.routes';
import './styles.css';

render(() => <Router>{props => <App>{props.children}</App>}</Router>, document.getElementById('root') as HTMLElement);
