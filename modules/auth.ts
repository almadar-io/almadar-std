/**
 * Auth Module - Session asks the client host answers
 *
 * One ask each, answered by the client host. Effect-position only; they run on the client.
 *
 * @packageDocumentation
 */

import type { StdOperatorMeta } from '../types.js';
import { BOOLEAN, EMIT_ENVELOPE, STRING, shape } from '../signature.js';
import { withKey } from './os-common.js';

export const AUTH_OPERATORS: Record<string, StdOperatorMeta> = {
  'auth/sign-in': {
    module: 'auth', category: 'std-auth',
    host: 'substrate',
    minArity: 1, maxArity: 2,
    description: 'Start the viewer session through the host auth provider. The request names the method: google (with viewer false, it only answers a credential: the sign-in runs on a separate session and the viewer does not change); email (email, password); emailLink with a continueUrl sends the link, with a link completes the sign-in (exactly one of the two); customToken (token); persona (persona: the id of a development persona; the host asks its sign-in service for a session of that persona, which only a development service with personas on gives); session answers the viewer this host already has signed in, with no prompt, and fails denied when none is. Success carries { uid, email?, displayName?, idToken? }, idToken being the ID token of the viewer (emailLink send: { sent: true }); failure carries { error, kind } with kind cancelled, denied, invalid or unavailable.',
    hasSideEffects: true, runsOn: 'client', returnType: 'void',
    exampleSource: 'module',
    effect: { kind: 'custom', produces: withKey(shape({ uid: STRING, email: STRING, displayName: STRING, sent: BOOLEAN, idToken: STRING }, ['idToken', 'uid', 'email', 'displayName', 'sent'])), failure: 'substrate' },
    params: [
      { name: 'request', type: shape({ method: STRING, email: STRING, password: STRING, token: STRING, persona: STRING, continueUrl: STRING, link: STRING, viewer: BOOLEAN }, ['email', 'password', 'token', 'persona', 'continueUrl', 'link', 'viewer']), description: 'The method (google | email | emailLink | customToken | persona | session) and the credentials it takes' },
      { name: 'options', type: EMIT_ENVELOPE, description: 'Optional trailing options: { emit: { success, failure, key? } } routes the success payload and the { error, kind } failure', optional: true }
    ],
    example: '["auth/sign-in", { "method": "email", "email": "ada@example.com", "password": "secret" }, { "emit": { "success": "SIGNED_IN", "failure": "SIGN_IN_FAILED" } }]',
  },
  'auth/consent': {
    module: 'auth', category: 'std-auth',
    host: 'substrate',
    minArity: 1, maxArity: 2,
    description: 'Send the viewer to an authorization URL through the host and return the redirect it ends on. The request is { authorizeUrl }; the host opens it, waits for the redirect back, and answers the code and state query params of the final URL as they are (state checking stays in the program). Success carries { code, state }; failure carries { error, kind } with kind cancelled, denied, invalid or unavailable.',
    hasSideEffects: true, runsOn: 'client', returnType: 'void',
    exampleSource: 'module',
    effect: { kind: 'custom', produces: withKey(shape({ code: STRING, state: STRING }, [])), failure: 'substrate' },
    params: [
      { name: 'request', type: shape({ authorizeUrl: STRING }, []), description: 'The authorization URL the viewer is sent to' },
      { name: 'options', type: EMIT_ENVELOPE, description: 'Optional trailing options: { emit: { success, failure, key? } } routes the { code, state } payload and the { error, kind } failure', optional: true }
    ],
    example: '["auth/consent", { "authorizeUrl": "@entity.authorizeUrl" }, { "emit": { "success": "CONSENT_GRANTED", "failure": "CONSENT_FAILED" } }]',
  },
  'auth/sign-out': {
    module: 'auth', category: 'std-auth',
    host: 'substrate',
    minArity: 0, maxArity: 0,
    description: 'End the viewer session through the host auth provider. A success ends the credential the host held: the client forgets the viewer it kept.',
    hasSideEffects: true, runsOn: 'client', returnType: 'void', endsHostCredential: true,
    params: [],
    example: '["auth/sign-out"]',
  },
};

export function getAuthOperators(): string[] {
  return Object.keys(AUTH_OPERATORS);
}
