import type {GetStaticPaths, GetStaticProps} from 'next';
import Head from 'next/head';
import Link from 'next/link';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/router';
import styles from './docs.module.css';
import type {Doc, DocMeta} from '../../utils/docs';

interface Props {
  doc: Doc;
  nav: DocMeta[];
}

const href = (slug: string) => (slug ? `/docs/${slug}` : '/docs');

export default function DocsPage({doc, nav}: Props) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [router.asPath]);

  useEffect(() => {
    if (!doc.hasMermaid) return;
    let cancelled = false;
    void import('mermaid').then(({default: mermaid}) => {
      if (cancelled) return;
      mermaid.initialize({startOnLoad: false, theme: 'neutral'});
      void mermaid.run({querySelector: `.${styles.content} pre.mermaid`});
    });
    return () => {
      cancelled = true;
    };
  }, [doc.slug, doc.hasMermaid]);

  return (
    <div className={styles.shell}>
      <Head>
        <title>{`${doc.title} | FireAlert Docs`}</title>
        {doc.description && (
          <meta name="description" content={doc.description} />
        )}
      </Head>

      <header className={styles.topbar}>
        <Link href="/docs" className={styles.brand}>
          FireAlert <span>Docs</span>
        </Link>
        <button
          type="button"
          className={styles.menuButton}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(open => !open)}>
          Menu
        </button>
        <a
          className={styles.github}
          href="https://github.com/Plant-for-the-Planet-org/FireAlert"
          target="_blank"
          rel="noreferrer">
          GitHub
        </a>
      </header>

      <div className={styles.body}>
        <nav
          className={`${styles.sidebar} ${menuOpen ? styles.sidebarOpen : ''}`}>
          {nav.map(item => (
            <Link
              key={item.slug}
              href={href(item.slug)}
              className={item.slug === doc.slug ? styles.active : undefined}>
              {item.title}
            </Link>
          ))}
        </nav>

        <main className={styles.main}>
          <article
            className={styles.content}
            dangerouslySetInnerHTML={{__html: doc.html}}
          />
          <footer className={styles.footer}>
            <a
              href={`https://github.com/Plant-for-the-Planet-org/FireAlert/edit/develop/docs/${
                doc.slug || 'index'
              }.md`}
              target="_blank"
              rel="noreferrer">
              Edit this page on GitHub
            </a>
          </footer>
        </main>
      </div>
    </div>
  );
}

export const getStaticPaths: GetStaticPaths = async () => {
  const {getAllDocs} = await import('../../utils/docs');
  return {
    paths: getAllDocs().map(d => ({
      params: {slug: d.slug ? [d.slug] : []},
    })),
    fallback: false,
  };
};

export const getStaticProps: GetStaticProps<Props> = async ({params}) => {
  const {getAllDocs, getDoc} = await import('../../utils/docs');
  const parts = (params?.slug as string[] | undefined) ?? [];
  const doc = getDoc(parts.join('/'));
  if (!doc) return {notFound: true};
  return {props: {doc, nav: getAllDocs()}};
};
