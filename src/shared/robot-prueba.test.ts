import { expect, it } from 'vitest'

// Temporal: falla a propósito para comprobar que el robot no une un PR en rojo
it('falla a propósito', () => expect(true).toBe(false))
