# Security

## Reporting a problem

Please do not open a public issue for a security problem.

Report it privately through GitHub: on the repository's **Security** tab choose **Report a
vulnerability**. Say what the problem is, how to reproduce it, and which version you saw it in.

You will get an answer as soon as a maintainer has read it. Once a fix is released, the problem is
described in the changelog, with credit to you unless you would rather not be named.

## Supported versions

Fixes go into the latest release. OpenGrid is before 1.0, so older versions are not patched.

## What to keep in mind when using the grid

- The grid shows cell values as text. It never sets HTML from your data. A `cellRenderer` you write is
  your own code, and escaping what it draws is up to it.
- CSV export writes values as they are. A spreadsheet program may run a cell that starts with `=`, `+`,
  `-` or `@` as a formula, so clean values that come from people you do not trust before exporting them. A column's
  `valueFormatter` is one place to do it, because the export writes the formatted text.
