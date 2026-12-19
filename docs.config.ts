// The docs site, built by lectio (`pnpm docs:build`, see RELEASE.md).
//
// The file imports nothing: lectio reads it as a plain object. Its shape is
// `DocsConfig` in `@eventuras/lectio-docs`, a dependency of `lectio-docs`; if
// you want the type here, import it type-only, so nothing has to resolve when
// lectio loads the file.
export default {
  // Where lectio puts the collected Markdown and its build of the site.
  output: '.lectio',

  // Source order is sidebar order.
  sources: [
    { glob: 'docs/**/*.md', target: '/', order: ['getting-started', 'guides'] },
    {
      // The root README is left out: it is a copy of scribo-markdown's.
      glob: 'packages/*/README.md',
      // The deprecated wrapper of the editor's old name.
      ignore: ['packages/scribo/README.md'],
      target: '/packages',
      titleFromPackageJson: true,
      sectionTitle: 'Packages',
      order: [
        'scribo-markdown',
        'scribo-core',
        'scribo-react',
        'scribo-music-core',
        'scribo-chords',
        'scribo-notation',
        'scribo-book-core',
        'scribo-book-react',
        'scribo-book-pdf',
        'scribo-code-prism',
      ],
    },
  ],

  editUrl: 'https://github.com/losol/scribo/edit/main/{path}',
  sourceUrl: 'https://github.com/losol/scribo/blob/main/{path}',

  site: {
    title: 'Scribo',
    githubUrl: 'https://github.com/losol/scribo',
  },
};
