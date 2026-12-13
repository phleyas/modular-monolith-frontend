import 'solid-js';

declare module '@solidjs/web' {
  namespace JSX {
    interface IntrinsicElements {
      'ion-app': Record<string, unknown>;
      'ion-header': Record<string, unknown>;
      'ion-toolbar': Record<string, unknown>;
      'ion-title': Record<string, unknown>;
      'ion-content': Record<string, unknown>;
      'ion-footer': Record<string, unknown>;
      'ion-segment': Record<string, unknown>;
      'ion-segment-button': Record<string, unknown>;
      'ion-label': Record<string, unknown>;
    }
  }
}
