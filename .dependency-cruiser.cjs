const modules = ['users', 'catalog', 'incidents'];

module.exports = {
  forbidden: [
    { name: 'notifications-without-core-business', severity: 'error',
      from: { path: '^services/notifications/' }, to: { path: '^src/modules/' } },
    { name: 'core-without-notifications-implementation', severity: 'error',
      from: { path: '^src/' }, to: { path: '^services/notifications/' } },
    { name: 'notification-domain-only-domain', severity: 'error',
      from: { path: '^services/notifications/domain/' },
      to: { path: '^(src|services)/', pathNot: '^(src/shared/domain/|services/notifications/domain/)' } },
    { name: 'notification-domain-without-packages', severity: 'error',
      from: { path: '^services/notifications/domain/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'core'] } },
    { name: 'notification-application-without-adapters', severity: 'error',
      from: { path: '^services/notifications/application/' }, to: { path: '/adapters/' } },
    { name: 'notification-application-without-frameworks', severity: 'error',
      from: { path: '^services/notifications/application/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-optional'] } },
    {
      name: 'no-unresolved-imports',
      severity: 'error',
      from: { path: '^(src|services)/' },
      to: { couldNotResolve: true },
    },
    {
      name: 'no-circular-imports',
      severity: 'error',
      from: { path: '^(src|services)/' },
      to: { circular: true },
    },
    {
      name: 'domain-only-depends-on-domain',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+|shared)/domain/' },
      to: {
        path: '^src/',
        pathNot: '^src/(modules/[^/]+|shared)/domain/',
      },
    },
    {
      name: 'domain-without-infrastructure-packages',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+|shared)/domain/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'core'] },
    },
    {
      name: 'application-without-adapters',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+|shared)/application/' },
      to: { path: '^src/(.*/adapters/|(app|server)\\.ts$)' },
    },
    {
      name: 'application-without-frameworks',
      severity: 'error',
      from: { path: '^src/(modules/[^/]+|shared)/application/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-optional'] },
    },
    {
      name: 'shared-without-business-modules',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'http-without-persistence',
      severity: 'error',
      from: { path: '/adapters/http/' },
      to: { path: '/adapters/(postgres|memory)/' },
    },
    {
      name: 'persistence-without-application-or-http',
      severity: 'error',
      from: { path: '/adapters/(postgres|memory)/' },
      to: { path: '/(application|adapters/http)/' },
    },
    ...modules.flatMap((name) => [
      {
        name: `${name}-uses-public-module-interfaces`,
        severity: 'error',
        from: { path: `^src/modules/${name}/` },
        to: {
          path: '^src/modules/',
          pathNot: [`^src/modules/${name}/`, '^src/modules/[^/]+/index\\.ts$'],
        },
      },
      {
        name: `${name}-public-interface-without-implementation`,
        severity: 'error',
        from: { path: `^src/modules/${name}/index\\.ts$` },
        to: { path: '/(application|adapters)/' },
      },
    ]),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
