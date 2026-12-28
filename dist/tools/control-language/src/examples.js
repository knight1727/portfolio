export const EXAMPLES = [
  ['Water tank', `input level, leak off
output pump, drain, alarm

when level < 30 { pump = on }
when level > 80 { pump = off }
when level > 90 for 3 s { drain = on }
when level < 70 { drain = off }
when leak or drain { pump = off }
when leak for 2 s { alarm = on }
when not leak { alarm = off }

never pump and drain
never pump and leak`],
  ['Motor starter', `input start off, stop off, speed
output star, delta
var run = off

when start and not stop { run = on }
when stop { run = off star = off delta = off }
when run and not delta { star = on }
when run and speed > 70 for 4 s { star = off delta = on }

never star and delta
never stop and (star or delta)`],
  ['Two pumps, one supply', `input level, fault off
output main, spare
var hold = off

when level < 40 { hold = on }
when level > 85 { hold = off }
if hold and not fault { main = on spare = off }
when hold and fault for 3 s { spare = on }
if not hold { main = off spare = off }
when fault { main = off }

never main and spare
never level > 85 and (main or spare)`]];
