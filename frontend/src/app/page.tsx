const steps = [
  "Register and verify your identity",
  "Pick an approved government system from the catalog",
  "Accept the Safe Harbor rules for that program",
  "Submit a private, encrypted vulnerability report",
  "An operator checks it and the system calculates the reward",
  "Get paid, then the agency fixes it and the operator retests",
];

export default function Home() {
  return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-24">
        <header className="flex flex-col gap-3">
          <h1 className="text-4xl font-semibold tracking-tight">CyberHunt KZ</h1>
          <p className="text-lg text-zinc-600 dark:text-zinc-400">
            A state bug bounty platform where registered researchers legally test
            approved government systems, report vulnerabilities confidentially,
            and receive a fair, guaranteed reward.
          </p>
        </header>
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-medium">How it works</h2>
          <ol className="list-decimal space-y-1 pl-6">
            {steps.map((step) => (
                <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
        <p className="text-sm text-zinc-500">
          Work in progress. Diploma project.
        </p>
      </main>
  );
}
