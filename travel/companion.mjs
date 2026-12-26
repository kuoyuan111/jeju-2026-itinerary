// Shared browser controls. Include only the functions themselves in each standalone guide.
export function offerPlans(trip, engine, current, query, hasResults, details) {
  const count = document.getElementById('stop-count');
  document.getElementById('other-plans')?.remove();
  if (!query || hasResults || !trip.plans?.length) return;
  const matches = engine.stopQuery(query, trip.places);
  const box = document.createElement('div');
  box.id = 'other-plans';
  for (const plan of trip.plans) {
    if (plan.id === current) continue;
    const { days } = engine.schedule(trip, plan.id);
    const index = days.findIndex((d, i) =>
      d.stops.some((s) => matches(d, i + 1, s, s.flight?.start.slice(11, 16), details))
    );
    if (index < 0) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '切換到「' + plan.name + '」 · Day ' + (index + 1);
    button.onclick = () => {
      const target = '#home' + (plan.id === 'regular' ? '' : '~' + plan.id);
      addEventListener('hashchange', () => {
        if (location.hash !== target) return;
        const input = document.getElementById('stop-query');
        input.value = query;
        input.dispatchEvent(new Event('input'));
        (document.querySelector('#stop-results button') || input).focus();
      }, { once: true });
      location.hash = target;
    };
    box.append(button);
  }
  if (box.childElementCount) {
    count.textContent = '目前方案找不到，以下方案有符合的行程。';
    count.after(box);
  }
}

export const companions = [offerPlans];
