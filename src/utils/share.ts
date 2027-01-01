/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export function buildWhatsAppShareUrl(message: string): string {
  // encodeURIComponent throws on a lone surrogate, and this runs during render.
  return `https://wa.me/?text=${encodeURIComponent(message.replace(/\p{Surrogate}/gu, '\uFFFD'))}`;
}
