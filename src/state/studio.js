import { videoAvailability } from '../lib/presentation.js'
import { clampQuantity, normalizeRecipe, recipeKey, recipeReducer, signatureRecipe } from '../lib/recipe.js'

/** The one recipe that was filmed. It can be ordered in any quantity but never changed. */
export const cinematicRecipe = () => normalizeRecipe(videoAvailability().recipe)

/** The drink being prepared: the filmed one in cinematic mode, otherwise the visitor's own mix. */
export const activeRecipe = (state) =>
  state.mode === 'cinematic' ? { ...cinematicRecipe(), quantity: state.cinematicQuantity } : state.recipe

export const initialStudio = () => ({
  // The visitor's own mix. Cinematic mode never writes to it.
  recipe: signatureRecipe('caramel-latte'),
  prepared: false,
  completed: false,
  // The preparation opens on the filmed pour; preparing a mix of one's own leaves it.
  mode: 'cinematic',
  customMode: 'image',
  cinematicQuantity: 1,
  // Bumps whenever preparation starts afresh.
  session: 0,
})

const reset = (state, patch) => ({ ...state, prepared: false, completed: false, session: state.session + 1, ...patch })

/** Back to the visitor's own mix, in whichever custom view they last used. */
const customize = (state) => (state.mode === 'cinematic' ? reset(state, { mode: state.customMode }) : state)

export function studioReducer(state, action) {
  switch (action.type) {
    case 'selectCoffee':
    case 'set': {
      if (state.mode === 'cinematic' && action.field === 'quantity') {
        return { ...state, cinematicQuantity: clampQuantity(action.value) }
      }
      // Anything else changes a drink, and the filmed drink cannot change.
      const base = customize(state)
      const recipe = recipeReducer(base.recipe, action)
      if (recipe === base.recipe) return base
      // A changed drink must be prepared again; a changed quantity need not be.
      return recipeKey(recipe) === recipeKey(base.recipe) ? { ...base, recipe } : reset(base, { recipe })
    }
    case 'prepare':
      return reset(state, { prepared: true })
    case 'customize':
      return customize(state)
    case 'mode':
      if (action.mode === state.mode) return state
      if (action.mode === 'cinematic') {
        return videoAvailability().available ? reset(state, { mode: 'cinematic', customMode: state.mode }) : state
      }
      // Leaving the filmed drink starts over; swapping custom views keeps the pour.
      if (state.mode === 'cinematic') return reset(state, { mode: action.mode, customMode: action.mode })
      return { ...state, mode: action.mode, customMode: action.mode, completed: false, session: state.session + 1 }
    case 'filmed':
      // The filmed pour was watched to the end.
      return state.mode === 'cinematic' && !state.completed ? { ...state, prepared: true, completed: true } : state
    case 'complete':
      return state.prepared && !state.completed ? { ...state, completed: true } : state
    default:
      return state
  }
}
