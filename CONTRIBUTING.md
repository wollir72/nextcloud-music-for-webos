# Contributing

Bug reports and reproducible test results on different LG TVs are welcome. This is a small community project maintained in spare time, with no guaranteed support.

Please include:
- App version, TV model, webOS version and relevant reproduction steps.
- Whether the problem affects browsing, indexing, audio, authentication or artwork.
- Sanitized error messages, never your Nextcloud URL, passwords, QR login tokens, private filenames or screenshots containing personal information.

For code changes, use a focused branch and run:

```sh
node --test tests/*.test.cjs
ares-package .
```

The test suite uses Node's built-in runner. Browser behavior, audio output and the Magic Remote require device testing. Describe any tests that could not be performed. Preserve the existing local data formats and avoid unnecessary dependencies or server changes.

Contributions are intended to be distributed under the project's MIT license; keep third-party notices intact.
