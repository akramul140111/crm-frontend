const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** "$28,450". */
export const usd = (value: number) => USD.format(value)
