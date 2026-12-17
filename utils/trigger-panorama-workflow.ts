import "server-only";

export async function triggerPanoramaWorkflow(): Promise<boolean> {
  const token = process.env.PANORAMA_GITHUB_TOKEN;

  if (!token) {
    console.warn("Token de automatizacion IA no configurado.");
    return false;
  }

  try {
    const response = await fetch(
      "https://api.github.com/repos/yarlequegabriel900-sketch/anttonela-store/actions/workflows/escaparates-automaticos.yml/dispatches",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: "main",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    return response.ok;
  } catch {
    return false;
  }
}