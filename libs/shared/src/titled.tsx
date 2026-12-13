import { Component } from 'solid-js';
import { usePageTitle } from './use-page-title';

/** Wraps a page so it sets the document title while mounted. */
export const titled =
  (title: string, Page: Component): Component =>
  () => {
    usePageTitle(title);
    return <Page />;
  };
