#!/usr/bin/env node
// Checks that a pull request title follows the format described in CLAUDE.md
// ("Format commun"): type(scope): description
//
// Usage: PR_TITLE="..." node check-pr-title.mjs
//        node check-pr-title.mjs "..."
//
// The title is untrusted input: it is only ever read as a string, never
// evaluated or passed to a shell.

import { pathToFileURL } from 'node:url';

const TYPES = ['feature', 'bugfix', 'refactoring', 'test', 'docs', 'chore'];
const MAX_LENGTH = 72;

const quote = (value) => JSON.stringify(value);

export function checkTitle(title) {
  const errors = [];

  // Count characters, not UTF-16 units, so an emoji or an accent counts once.
  const length = [...title].length;
  if (length > MAX_LENGTH) {
    errors.push(`the line is ${length} characters long, the maximum is ${MAX_LENGTH}`);
  }

  // type, then an optional (scope), then everything else.
  const [, type, scope, rest] = /^([^(:\s]*)(?:\(([^)]*)\))?(.*)$/s.exec(title);

  if (!TYPES.includes(type)) {
    errors.push(
      `the type ${quote(type)} is not allowed: it must be exactly one of ${TYPES.join(', ')}` +
        ' (lowercase, not feat, fix, ci...)',
    );
  }

  if (scope !== undefined && !/^[a-z0-9-]+$/.test(scope)) {
    errors.push(
      scope === ''
        ? 'the scope is empty: write type(scope): or drop the parentheses'
        : `the scope ${quote(scope)} is invalid: only lowercase letters, digits and hyphens, no space`,
    );
  }

  if (scope === undefined && rest.startsWith('(')) {
    errors.push('the scope has no closing parenthesis');
  } else if (!rest.startsWith(': ')) {
    errors.push(
      'the type (and the scope, if any) must be followed by a colon and a space (": "), then the description',
    );
  } else {
    const description = rest.slice(2);
    if (description.trim() === '') {
      errors.push('the description is empty');
    } else if (/^\s/.test(description)) {
      errors.push('there must be exactly one space between the colon and the description');
    } else {
      if (/^\p{Lu}/u.test(description)) {
        errors.push('the description must not start with an uppercase letter');
      }
      if (description.endsWith('.')) {
        errors.push('the description must not end with a period');
      }
    }
  }

  return errors;
}

function main() {
  const title = process.argv[2] ?? process.env.PR_TITLE;
  if (title === undefined) {
    console.error('No title given: pass it as the first argument or in PR_TITLE.');
    process.exit(2);
  }

  const errors = checkTitle(title);
  if (errors.length === 0) {
    console.log(`OK: ${quote(title)} follows the conventions.`);
    return;
  }

  console.log(`Invalid pull request title: ${quote(title)}`);
  console.log('');
  for (const error of errors) console.log(`  - ${error}`);
  console.log('');
  console.log('Expected format (see CLAUDE.md, "Format commun"):');
  console.log('');
  console.log('  type(scope): description');
  console.log('');
  console.log(`  - type: one of ${TYPES.join(', ')}`);
  console.log('  - (scope): optional, lowercase letters, digits and hyphens');
  console.log('  - description: not empty, no leading uppercase letter, no final period');
  console.log(`  - ${MAX_LENGTH} characters at most for the whole line`);
  console.log('');
  console.log('Example: bugfix(rack): place the tile where it is dropped');
  console.log('');
  console.log('Edit the title of the pull request: the check runs again on its own.');

  // Surface the reasons in the checks summary too, on a single line with the
  // characters GitHub interprets in a workflow command escaped.
  if (process.env.GITHUB_ACTIONS === 'true') {
    const data = errors
      .join('; ')
      .replace(/%/g, '%25')
      .replace(/\r/g, '%0D')
      .replace(/\n/g, '%0A');
    console.log(`::error title=Invalid pull request title::${data}`);
  }

  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
