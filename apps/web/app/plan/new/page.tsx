import { redirect } from 'next/navigation'

/** The planner is one form on /start; old links keep their values. */
export default async function NewPlanRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === 'string') query.set(key, value)
  redirect(query.size > 0 ? `/start?${query}` : '/start')
}
