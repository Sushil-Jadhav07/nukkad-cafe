import menuData from '../data/menu.json' with { type: 'json' }
import options from '../data/options.json' with { type: 'json' }
import recipeModel from '../data/recipes.json' with { type: 'json' }
import media from '../data/media.json' with { type: 'json' }

export const menu = menuData
export { options, recipeModel, media }

export const asset = (path) => `/nukkad/${String(path).replace(/^\/+/, '')}`

export const getCoffee = (id) => menu.find((coffee) => coffee.id === id) ?? menu[0]

export const thumbnail = (id) => asset(`assets/thumbnails/${id}.webp`)

export const SIZE_LABELS = {
  single: 'Single',
  double: 'Double',
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
}

export const MILK_LABELS = { dairy: 'Dairy', oat: 'Oat', almond: 'Almond' }
export const SWEETNESS_LABELS = { none: 'None', light: 'Light', regular: 'Regular' }
export const FOAM_LABELS = { none: 'No foam', 'cold-foam': 'Cold foam', 'milk-foam': 'Milk foam' }
export const FINISH_LABELS = {
  none: 'No topping',
  'caramel-drizzle': 'Caramel drizzle',
  'chocolate-drizzle': 'Chocolate drizzle',
  'cocoa-dust': 'Cocoa dust',
}
export const SYRUP_LABELS = { none: 'No syrup', vanilla: 'Vanilla', caramel: 'Caramel', chocolate: 'Chocolate' }
export const TEMPERATURE_LABELS = { hot: 'Hot', iced: 'Iced' }

export const extraFor = (list, id) => list.find((entry) => entry.id === id)?.extra ?? 0
