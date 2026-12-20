import { ComponentType } from 'react';

export function Titled({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <>
      <title>{title}</title>
      {children}
    </>
  );
}

/** Route `lazy` loader: imports the page and sets the document title while it is shown. */
export const lazyTitled = (title: string, load: () => Promise<ComponentType>) => async () => {
  const Page = await load();
  function TitledPage() {
    return (
      <Titled title={title}>
        <Page />
      </Titled>
    );
  }
  return { Component: TitledPage };
};
