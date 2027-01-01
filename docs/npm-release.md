# Publishing the AIZEN alpha

Use a reviewed checkout with the matching README and docs available on the
repository's default branch. Check the public repository URLs and author
attribution. The package name is `@rizkyriann/aizen`. The unscoped name belongs
to a separate package. Publishing makes this alpha publicly downloadable.

1. Use Node.js >=22.12, a current npm CLI and `tar`. Run `npm ci` followed by
   `npm run release:check`. This invokes `npm publish --dry-run --access public
   --tag alpha`. Leave npm lifecycle scripts enabled: `prepublishOnly` runs
   typechecking, tests, a clean build and the isolated tarball smoke test.
2. Inspect the file list: six `dist` files, `package.json`, `README.md` and
   `LICENSE`. No examples, simulation, test files or credentials should ship.
3. Authenticate interactively with `npm login --registry=https://registry.npmjs.org/`
   and check `npm whoami --registry=https://registry.npmjs.org/`. Confirm the
   account owns the `@rizkyriann` scope or has publishing rights there. Follow
   npm's two-factor authentication prompts. Never commit credentials.
4. Check `npm view @rizkyriann/aizen versions --registry=https://registry.npmjs.org/`.
   A first release can return 404; this alone does not establish permission.
   A published version cannot be reused. Confirm the intended alpha version in
   `package.json` and `package-lock.json`.
5. Only when authorized to publish, run `npm publish --access public --tag alpha`.
   Verify with `npm view @rizkyriann/aizen dist-tags --registry=https://registry.npmjs.org/`
   and install `@rizkyriann/aizen@alpha` in a clean application.

For future stable releases, review the version, dist-tag, package smoke
assertions and documentation together before changing the alpha defaults.
