const HEADING = '📚 **Sources & References:**';

/** Adds the list of sources under a document answer, unless the model already wrote one. */
async function refiner(state) {
  let { response } = state;

  if (state.sources?.length > 0 && !response.includes(HEADING)) {
    const citations = state.sources
      .map((s, idx) => `[${idx + 1}] **${s.document}** (Page ${s.page}): "${s.snippet}"`)
      .join('\n');
    response = `${response}\n\n---\n${HEADING}\n${citations}`;
  }

  return {
    response,
    steps: [{ node: 'refiner', timestamp: Date.now() }],
  };
}

module.exports = refiner;
