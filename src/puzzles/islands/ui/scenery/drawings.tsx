import type { ComponentChildren, JSX } from 'preact';
import { treeLeaves, treeTrunk } from '../../../../board/tree';
import type { Rng } from '../../../random';
import type { KindName } from './kinds';

/**
 * Small drawings that stand on the islands. The middle of the foot is at 0, 0, and a cell is 1
 * wide. Light comes from the left, so what faces right is darker. Colours are only here, as
 * nothing else uses them.
 */

/** A lit side and a shaded one. */
type Tones = readonly [lit: string, shaded: string];

const roofs: readonly Tones[] = [
  ['#c9714e', '#b05a3b'],
  ['#c9714e', '#b05a3b'],
  ['#a8584f', '#8f463f'],
  ['#d9a441', '#c08c30'],
  ['#66809a', '#526b84'],
  ['#7d8f5a', '#687a48'],
  ['#8a6d8c', '#735875'],
];
const walls: readonly Tones[] = [
  ['#f6eedb', '#ddd0b4'],
  ['#f3dcc8', '#d9bda4'],
  ['#dfe8ec', '#bfced6'],
  ['#f4e3a9', '#d9c583'],
  ['#f0d0cb', '#d3aea8'],
  ['#fbf9f2', '#d3d5d2'],
];
const plaster = walls[0]!;
const slate = '#5f6f7d';
const glass = '#8b9aa3';
const wood = '#7b5a42';
const bark = '#6d533d';
const leaf: Tones = ['#649e6b', '#4c885a'];
const stone: Tones = ['#c2c4be', '#8e918b'];
const bank = '#cfc3a4';
/** Close to the grass, for large patches. */
const cobbles: Tones = ['#bdbf9c', '#a5ab86'];
const sand = '#d3cd9b';
const water = '#8cc4de';
const foam = '#eaf6fb';
const wool = '#fbf9f2';
const hiveColours: readonly Tones[] = [
  ['#f4e3a9', '#d9c583'],
  ['#fbf9f2', '#d3d5d2'],
  ['#bcd3dc', '#9db8c4'],
];
const fruit = ['#d9573f', '#e5b33c', '#7fae52'];
const petals = ['#f2d15c', '#e9a0b0', '#fbf9f2', '#c79bd1'];
const crops: readonly Tones[] = [
  ['#dcc66d', '#c4ab52'],
  ['#a9c26a', '#8aa850'],
  ['#ad98c4', '#927ba9'],
];

interface PlaceProps {
  x: number;
  y: number;
}

const At = ({ x, y, children }: PlaceProps & { children: ComponentChildren }) => (
  <g transform={`translate(${x} ${y})`}>{children}</g>
);

const Block = (props: { x: number; y: number; width: number; height: number; fill: string }) => (
  <rect {...props} />
);

const Dot = ({ x, y, r, ry = r, fill }: PlaceProps & { r: number; ry?: number; fill: string }) => (
  <ellipse cx={x} cy={y} rx={r} ry={ry} fill={fill} />
);

const Tree = ({ x, y, scale, fill = leaf[1] }: PlaceProps & { scale: number; fill?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${scale}) translate(0 -0.34)`}>
    <path d={treeTrunk} stroke={bark} stroke-width="0.09" fill="none" />
    <path d={treeLeaves} fill={fill} />
  </g>
);

const Pine = ({ x, y, scale }: PlaceProps & { scale: number }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <Block x={-0.04} y={-0.14} width={0.08} height={0.14} fill={bark} />
    <path d="M-.28-.12l.16-.24h-.08l.12-.21h-.06l.14-.25l.14 .25h-.06l.12 .21h-.08l.16 .24z" fill="#3f7a58" />
    <path d="M.0-.82l.14 .25h-.06l.12 .21h-.08l.16 .24h-.2q.03-.4-.08-.7z" fill="#33664a" />
  </g>
);

const Palm = ({ x, y, scale, lean }: PlaceProps & { scale: number; lean: number }) => (
  <g transform={`translate(${x} ${y}) scale(${scale * lean} ${scale})`}>
    <path d="M0 0q.02-.3 .16-.52" stroke="#96744f" stroke-width="0.07" fill="none" />
    <path
      d="M.16-.54q-.16-.2-.38-.02q.2-.05 .38 .02zM.16-.54q-.08-.3-.32-.27q.2 .06 .32 .27zM.16-.54q.02-.3 .28-.3q-.18 .1-.28 .3zM.16-.54q.2-.18 .38 .04q-.18-.08-.38-.04zM.16-.54q-.2-.02-.24 .2q.1-.14 .24-.2zM.16-.54q.18 .02 .2 .22q-.08-.14-.2-.22z"
      fill="#3f8557"
      stroke="#3f8557"
      stroke-width="0.04"
      stroke-linejoin="round"
    />
  </g>
);

/** A few blades of tall grass. */
const Tuft = ({ x, y, fill }: PlaceProps & { fill: string }) => (
  <path
    d={`M${x - 0.03} ${y}q-.005-.05-.02-.065q.025 .015 .035 .04q0-.04 .012-.07q.012 .035 .012 .07q.012-.025 .033-.04q-.015 .025-.018 .065z`}
    fill={fill}
  />
);

const Bush = ({ x, y, r }: PlaceProps & { r: number }) => (
  <>
    <Dot x={x} y={y - r * 0.6} r={r} fill={leaf[1]} />
    <Dot x={x - r * 0.25} y={y - r * 0.85} r={r * 0.6} fill={leaf[0]} />
  </>
);

/** Its gable to the left and the long side of the roof to the right. */
function House({
  x,
  y,
  width,
  floors = 1,
  roof,
  wall,
}: PlaceProps & { width: number; floors?: number; roof: Tones; wall: Tones }) {
  const height = floors * 0.075 + 0.015;
  const gable = Math.min(0.105, width / 2);
  const ridge = -height - 0.083 - 0.02 * floors;
  const windows: JSX.Element[] = [];
  for (let floor = 0; floor < floors; floor++) {
    for (let at = gable + 0.03; at < width - 0.035; at += 0.056) {
      windows.push(<Block x={at} y={-floor * 0.075 - 0.055} width={0.024} height={0.03} fill={glass} />);
    }
    if (floor > 0) {
      windows.push(
        <Block x={gable * 0.36} y={-floor * 0.075 - 0.052} width={gable * 0.34} height={0.034} fill={glass} />,
      );
    }
  }
  return (
    <At x={x - width / 2} y={y}>
      <path d={`M.008 0V${-height}L${gable / 2} ${ridge + 0.01}L${gable} ${-height}V0z`} fill={wall[0]} />
      <Block x={gable} y={-height} width={width - gable - 0.008} height={height} fill={wall[1]} />
      <path
        d={`M${gable / 2 + 0.004} ${ridge}H${width - gable * 0.42}L${width + 0.008} ${-height + 0.008}H${gable + 0.004}z`}
        fill={roof[1]}
      />
      <path
        d={`M-.01 ${-height + 0.01}L${gable / 2 + 0.004} ${ridge}L${gable / 2 + 0.016} ${ridge + 0.02}L.012 ${-height + 0.022}z`}
        fill={roof[0]}
      />
      <Block x={gable * 0.36} y={-0.05} width={gable * 0.34} height={0.05} fill={wood} />
      {windows}
    </At>
  );
}

const Pond = ({ x, y, hasReeds }: PlaceProps & { hasReeds: boolean }) => (
  <At x={x} y={y}>
    <path
      d="M-.22-.09q0-.12 .15-.12q.09 .02 .15-.01q.15 0 .15 .1q0 .12-.15 .12q-.07-.02-.13 .01q-.17 .01-.17-.1z"
      fill={water}
      stroke={bank}
      stroke-width="0.024"
    />
    <path d="M-.1-.13h.09M.03-.07h.08" stroke={foam} stroke-width="0.014" stroke-linecap="round" />
    {hasReeds ? (
      <path
        d="M-.19-.02v-.1M-.165-.01v-.12M-.14 0v-.09"
        stroke={leaf[1]}
        stroke-width="0.014"
        stroke-linecap="round"
      />
    ) : (
      <Bush x={0.21} y={-0.12} r={0.04} />
    )}
    {/* A duck. */}
    <Dot x={0.02} y={-0.1} r={0.02} ry={0.012} fill={wool} />
    <Dot x={0.037} y={-0.112} r={0.01} fill={wool} />
  </At>
);

const Field = ({ x, y, tones }: PlaceProps & { tones: Tones }) => (
  <At x={x} y={y}>
    {Array.from({ length: 7 }, (_, row) => (
      <path d={`M${row * 0.062 - 0.19}-.25h.062l-.03 .27h-.062z`} fill={tones[row % 2]!} />
    ))}
  </At>
);

const Stall = ({ x, y, stripe, rng }: PlaceProps & { stripe: string; rng: Rng }) => (
  <At x={x} y={y}>
    <Block x={-0.07} y={-0.055} width={0.14} height={0.055} fill="#a07a55" />
    <Block x={-0.07} y={-0.13} width={0.012} height={0.09} fill={wood} />
    <Block x={0.058} y={-0.13} width={0.012} height={0.09} fill={wood} />
    {[-0.04, 0, 0.04].map((at) => (
      <Dot x={at} y={-0.06} r={0.016} fill={rng.pick(fruit)} />
    ))}
    {[0, 1, 2, 3, 4].map((at) => (
      <path
        d={`M${at * 0.026 - 0.065}-.18h.026l${at * 0.008 - 0.012} .06h-.034z`}
        fill={at % 2 ? wool : stripe}
      />
    ))}
  </At>
);

/** A row of pointed logs, with the feet at `y`. */
function palisade(x: number, width: number, y: number): string {
  const log = 0.04;
  const logs = Math.round(width / log);
  return `M${x} ${y}v-.12${`l${log / 2}-.025l${log / 2} .025`.repeat(logs)}v.12z`;
}

/** A wall with battlements along the top. */
function Wall({
  x,
  y = 0,
  width,
  height,
  fill,
}: {
  x: number;
  y?: number;
  width: number;
  height: number;
  fill: string;
}) {
  const teeth = Math.max(2, Math.round(width / 0.05));
  const tooth = width / (2 * teeth - 1);
  const top = Array.from({ length: teeth }, (_, index) =>
    index < teeth - 1 ? `h${tooth}v.022h${tooth}v-.022` : `h${tooth}`,
  );
  return <path d={`M${x} ${y}v${-height}${top.join('')}v${height}z`} fill={fill} />;
}

/** A herd of three or four. `draw` gets an animal that faces to the right. */
const Herd = ({ rng, draw }: { rng: Rng; draw: () => ComponentChildren }) => (
  <>
    {[
      { x: -0.12, y: -0.13 },
      { x: 0.1, y: -0.15 },
      { x: -0.03, y: 0 },
      { x: 0.16, y: -0.01 },
    ]
      .slice(0, 3 + rng.int(2))
      .map(({ x, y }) => (
        <g
          transform={`translate(${x + shift(rng, 0.015)} ${y + shift(rng, 0.012)}) scale(${flip(rng) ? 1 : -1} 1)`}
        >
          {draw()}
        </g>
      ))}
  </>
);

/** Numbers around 0, up to `most` away. */
const shift = (rng: Rng, most: number) => (rng.int(201) / 100 - 1) * most;
const flip = (rng: Rng) => rng.int(2) === 0;
const paint = (rng: Rng) => ({ roof: rng.pick(roofs), wall: rng.pick(walls) });

/** Each gets random numbers that are the same every time for the same item. */
export const drawings: Record<KindName, (rng: Rng) => ComponentChildren> = {
  square: () => (
    <At x={0} y={-0.12}>
      <Dot x={0} y={0} r={0.22} ry={0.135} fill={cobbles[1]} />
      <Dot x={0} y={-0.006} r={0.212} ry={0.127} fill={cobbles[0]} />
      <Dot x={0} y={0.01} r={0.125} ry={0.075} fill={stone[1]} />
      <Dot x={0} y={0} r={0.125} ry={0.073} fill={stone[0]} />
      <Dot x={0} y={0} r={0.1} ry={0.055} fill="#86b4c4" />
      <Block x={-0.016} y={-0.1} width={0.032} height={0.1} fill={stone[0]} />
      <path
        d="M-.075-.02q.02-.15 .075-.15q.055 0 .075 .15M-.035-.02q.005-.13 .035-.13q.03 0 .035 .13"
        stroke="#d3e4e6"
        stroke-width="0.011"
        fill="none"
      />
    </At>
  ),
  market: (rng) => (
    <>
      <Dot x={0} y={-0.07} r={0.28} ry={0.15} fill={cobbles[0]} />
      <Stall x={-0.1} y={-0.1} stripe="#3f78ad" rng={rng} />
      <Stall x={0.12} y={-0.07} stripe="#c9573f" rng={rng} />
      <Stall x={-0.03} y={0.05} stripe="#d9a02f" rng={rng} />
    </>
  ),
  golf: () => (
    <g transform="scale(1.1)">
      <path
        d="M-.27-.1q-.02-.15 .14-.15q.1 .02 .18-.02q.2-.02 .21 .13q0 .16-.18 .15q-.1-.04-.17 0q-.17 .02-.18-.11z"
        fill="#8dba78"
      />
      <Dot x={-0.15} y={-0.06} r={0.07} ry={0.035} fill={sand} />
      <Dot x={0.19} y={-0.17} r={0.045} ry={0.026} fill={sand} />
      <Dot x={0.07} y={-0.1} r={0.018} ry={0.009} fill="#33623f" />
      <Block x={0.066} y={-0.3} width={0.01} height={0.2} fill="#e6e4d6" />
      <path d="M.076-.3l.075 .028l-.075 .028z" fill="#bd6257" />
    </g>
  ),
  stones: (rng) => (
    <>
      <Dot x={0} y={-0.1} r={0.24} ry={0.14} fill="#83b076" />
      {/* Around a ring, those at the back first. */}
      {[6, 5, 7, 4, 0, 3, 1, 2].map((index) => {
        const angle = ((index + 0.25) / 8) * 2 * Math.PI;
        const height = 0.095 + shift(rng, 0.02);
        return (
          <At x={Math.cos(angle) * 0.21} y={Math.sin(angle) * 0.115 - 0.09}>
            <path d={`M-.026 0V${0.02 - height}q.026-.035 .052 0V0z`} fill={stone[0]} />
            <Block x={0.006} y={0.012 - height} width={0.02} height={height - 0.012} fill={stone[1]} />
          </At>
        );
      })}
    </>
  ),
  hall: (rng) => (
    <>
      <Block x={-0.21} y={-0.165} width={0.336} height={0.165} fill={plaster[0]} />
      <Block x={0.126} y={-0.165} width={0.084} height={0.165} fill={plaster[1]} />
      <path d="M-.224-.165l.064-.09h.32l.064 .09z" fill={rng.pick(roofs)[1]} />
      <Block x={-0.034} y={-0.335} width={0.07} height={0.1} fill={plaster[0]} />
      <path d="M-.046-.335l.047-.08l.047 .08z" fill={slate} />
      {[0, 1, 2, 3, 4, 5].map((column) => {
        const x = column * 0.065 - 0.18;
        const isDoor = column === 2 || column === 3;
        return (
          <>
            <Block x={x} y={-0.127} width={0.03} height={0.036} fill={glass} />
            {!isDoor && <Block x={x} y={-0.055} width={0.03} height={0.036} fill={glass} />}
          </>
        );
      })}
      <Block x={-0.035} y={-0.07} width={0.07} height={0.07} fill={wood} />
    </>
  ),
  castle: (rng) => {
    const roof = rng.pick(roofs);
    return (
      <>
        <Wall x={-0.085} y={-0.1} width={0.17} height={0.24} fill={stone[0]} />
        <Wall x={0.025} y={-0.1} width={0.06} height={0.24} fill={stone[1]} />
        <Block x={-0.045} y={-0.27} width={0.022} height={0.04} fill="#5c605e" />
        <Block x={-0.004} y={-0.43} width={0.009} height={0.1} fill={bark} />
        <path d="M.005-.43l.075 .025l-.075 .025z" fill={roof[0]} />
        <Wall x={-0.17} width={0.34} height={0.15} fill="#b3b5af" />
        {[-0.255, 0.155].map((x) => (
          <>
            <Block x={x} y={-0.23} width={0.1} height={0.23} fill={stone[0]} />
            <Block x={x + 0.06} y={-0.23} width={0.04} height={0.23} fill={stone[1]} />
            <path d={`M${x - 0.012}-.225l.062-.12l.062 .12z`} fill={roof[1]} />
            <path d={`M${x - 0.012}-.225l.062-.12l.012 .12z`} fill={roof[0]} />
            <Block x={x + 0.028} y={-0.17} width={0.018} height={0.04} fill="#5c605e" />
          </>
        ))}
        <path d="M-.045 0v-.06q.045-.06 .09 0v.06z" fill={wood} />
      </>
    );
  },
  mountain: () => (
    <>
      <path d="M-.36 .01q.1-.03 .15-.16l.05-.05l.07-.12l.05-.14l.045-.03l.05 .06l.06 .13l.06 .05l.06 .11q.05 .11 .13 .15z" fill="#a3a69d" />
      <path d="M.005-.49l.05 .06l.06 .13l.06 .05l.06 .11q.05 .11 .13 .15h-.27l-.07-.12l.03-.1l-.05-.09z" fill="#868a83" />
      <path d="M-.09-.32l.05-.14l.045-.03l.05 .06l.045 .1l-.035-.02l-.03 .045l-.04-.05l-.035 .05z" fill="#f4f6f4" />
      <path d="M.005-.49l.05 .06l.045 .1l-.035-.02l-.03 .045l-.02-.09z" fill="#d5dcdc" />
      {/* Meadows reach up its foot. */}
      <path d="M-.36 .01q.1-.03 .14-.12q.03 .05 .08 .03q.05 .05 .12 .02q.07 .04 .12-.01q.06 .03 .11-.01q.05 .07 .13 .09z" fill="#69955d" />
      <Tree x={-0.2} y={0.02} scale={0.2} />
      <Tree x={-0.09} y={0.035} scale={0.24} />
      <Tree x={0.18} y={0.03} scale={0.22} />
    </>
  ),
  church: (rng) => (
    <>
      <House x={0.04} y={0} width={0.24} floors={1.3} roof={rng.pick(roofs)} wall={plaster} />
      <Block x={-0.17} y={-0.24} width={0.065} height={0.24} fill={plaster[0]} />
      <Block x={-0.105} y={-0.24} width={0.04} height={0.24} fill={plaster[1]} />
      <path d="M-.182-.24l.064-.15l.065 .15z" fill={slate} />
      <Block x={-0.152} y={-0.2} width={0.03} height={0.045} fill={glass} />
    </>
  ),
  mill: (rng) => (
    <At x={0} y={0.05}>
      <path d="M-.075 0l.025-.24h.1l.025 .24z" fill={plaster[0]} />
      <path d="M.02 0l-.005-.24h.035l.025 .24z" fill={plaster[1]} />
      <path d="M-.062-.235l.062-.095l.062 .095z" fill={rng.pick(roofs)[1]} />
      <Block x={-0.02} y={-0.06} width={0.034} height={0.06} fill={wood} />
      <g transform={`translate(0 -0.26) rotate(${20 + shift(rng, 15)})`}>
        {[0, 90, 180, 270].map((angle) => (
          <g transform={`rotate(${angle})`}>
            <path d="M0 0h.17" stroke={bark} stroke-width="0.014" />
            <path d="M.04 0h.13v.045h-.13z" fill="#efe6cf" />
          </g>
        ))}
      </g>
    </At>
  ),
  lighthouse: () => (
    <>
      <path d="M-.12 .04q0-.06 .06-.07h.13q.05 .01 .05 .07z" fill={stone[1]} />
      <path d="M-.06 0l.02-.28h.08l.02 .28z" fill={wool} />
      <path d="M.015 0v-.28h.025l.02 .28z" fill="#d3d5d2" />
      <path d="M-.055-.07l.005-.065h.1l.005 .065zM-.046-.19l.005-.055h.082l.005 .055z" fill="#c9573f" />
      <Block x={-0.032} y={-0.33} width={0.064} height={0.05} fill="#f2d15c" />
      <Block x={-0.052} y={-0.288} width={0.104} height={0.014} fill={slate} />
      <path d="M-.046-.325l.046-.06l.046 .06z" fill={slate} />
    </>
  ),
  camp: (rng) => (
    <>
      <Tree x={0.18} y={-0.1} scale={0.27} />
      {[
        { x: -0.13, y: -0.07 },
        { x: 0.06, y: -0.1 },
      ].map(({ x, y }) => {
        const [lit, shaded] = rng.pick(roofs);
        return (
          <At x={x} y={y}>
            <path d="M-.08 0l.06-.11h.09l.03 .11z" fill={shaded} />
            <path d="M-.08 0l.06-.11l.05 .11z" fill={lit} />
            <path d="M-.045 0l.026-.065l.018 .065z" fill="#4a4540" />
          </At>
        );
      })}
      <Dot x={0.03} y={0.02} r={0.05} ry={0.028} fill={stone[1]} />
      <path d="M0 .02q0-.03 .025-.07q.04 .04 .035 .07q-.03 .015-.06 0z" fill="#e58a3c" />
    </>
  ),
  monument: () => (
    <>
      <Dot x={0} y={-0.01} r={0.18} ry={0.09} fill={cobbles[0]} />
      <Block x={-0.09} y={-0.05} width={0.18} height={0.05} fill="#c9c8c0" />
      <Block x={-0.065} y={-0.085} width={0.13} height={0.04} fill="#dddcd4" />
      <path d="M-.036-.08l.012-.25l.024-.04v.29z" fill="#eceae2" />
      <path d="M.036-.08l-.012-.25l-.024-.04v.29z" fill="#b3b1a8" />
    </>
  ),

  fort: () => (
    <>
      {/* The far side, the watchtower and the near side. */}
      <path d={palisade(-0.18, 0.36, -0.09)} fill="#7f6146" />
      <path d="M-.18-.1h.36l.02 .13h-.4z" fill="#b8a274" />
      <path d="M-.18-.21l-.02 .13v.1l.02-.1zM.18-.21l.02 .13v.1l-.02-.1z" fill={wood} />
      <path d="M.04-.13l.012-.13h.09l.012 .13" stroke={wood} stroke-width="0.016" fill="none" />
      <Block x={0.035} y={-0.275} width={0.124} height={0.05} fill="#a07a55" />
      <path d="M.02-.29l.077-.065l.077 .065z" fill={slate} />
      <path d={palisade(-0.2, 0.4, 0.03)} fill="#a07a55" />
      <path d="M.05 .03v-.13h.15v.13z" fill={wood} opacity="0.3" />
      <Block x={-0.085} y={-0.08} width={0.085} height={0.11} fill="#5f4532" />
    </>
  ),
  observatory: () => (
    <>
      <Block x={-0.11} y={-0.12} width={0.22} height={0.12} fill={wool} />
      <Block x={0.03} y={-0.12} width={0.08} height={0.12} fill="#d3d5d2" />
      <path d="M.0-.17l.09-.095l.035 .033l-.09 .095z" fill={slate} />
      <path d="M-.125-.12q0-.125 .125-.125t.125 .125z" fill="#a9b9c4" />
      <path d="M.02-.12q.03-.07 .01-.124q.095 .02 .095 .124z" fill="#8799a6" />
      <path d="M.045-.16l.075-.08l.03 .028l-.075 .08z" fill="#46525d" />
      <Block x={-0.075} y={-0.065} width={0.045} height={0.065} fill={wood} />
      <Bush x={0.125} y={0.02} r={0.03} />
    </>
  ),
  dish: () => (
    <>
      <Dot x={0} y={0.01} r={0.1} ry={0.035} fill={cobbles[0]} />
      <path d="M-.05 .01l.05-.15l.05 .15M-.03-.05h.06" stroke={slate} stroke-width="0.018" fill="none" />
      <g transform="translate(0 -0.17) rotate(-32)">
        <path d="M-.15-.02q.15 .16 .3 0z" fill="#aab4b8" />
        <Dot x={0} y={-0.02} r={0.15} ry={0.05} fill="#eef0ec" />
        <path d="M-.08-.015l.08-.1l.08 .1" stroke={slate} stroke-width="0.009" fill="none" />
        <Dot x={0} y={-0.115} r={0.017} fill={slate} />
      </g>
    </>
  ),
  balloon: (rng) => {
    const [lit, shaded] = rng.pick(roofs);
    return (
      <>
        <Dot x={0} y={0.01} r={0.075} ry={0.025} fill="#5f8a56" />
        <path d="M-.035-.05l-.055-.12M.035-.05l.055-.12" stroke={bark} stroke-width="0.008" />
        <path d="M-.12-.31q0-.13 .12-.13t.12 .13q0 .09-.085 .16h-.07q-.085-.07-.085-.16z" fill={lit} />
        <path d="M-.045-.15q-.035-.1-.03-.17q.01-.12 .075-.12q.065 0 .075 .12q.005 .07-.03 .17z" fill="#f3e6c4" />
        <path d="M.045-.15q.035-.1 .03-.17q-.01-.12-.075-.12q.12 0 .12 .13q0 .09-.085 .16z" fill={shaded} />
        <path d="M-.018-.15q-.01-.1-.01-.17q.005-.12 .028-.12q.023 0 .028 .12q0 .07-.01 .17z" fill={lit} />
        <Block x={-0.036} y={-0.06} width={0.072} height={0.052} fill="#a07a55" />
      </>
    );
  },

  cottage: (rng) => {
    const hasTree = flip(rng);
    return (
      <>
        {hasTree && <Tree x={0.12} y={0.01} scale={0.28} />}
        <House x={-0.06} y={0.01} width={0.2} {...paint(rng)} />
        {!hasTree && <Bush x={0.12} y={0.02} r={0.045} />}
      </>
    );
  },
  pair: (rng) => (
    <>
      <House x={-0.13} y={-0.02 + shift(rng, 0.02)} width={0.19} {...paint(rng)} />
      <House x={0.11} y={0.02 + shift(rng, 0.02)} width={0.19} {...paint(rng)} />
    </>
  ),
  farmhouse: (rng) => (
    <>
      <House x={0} y={0} width={0.32} {...paint(rng)} />
      <Bush x={-0.2} y={0.03} r={0.04} />
    </>
  ),
  house: (rng) => (
    <>
      <House x={0} y={0.02} width={0.32} floors={2} {...paint(rng)} />
      <Bush x={0.2} y={0.04} r={0.04} />
    </>
  ),
  terrace: (rng) => (
    <>
      {[0, 1, 2].map((index) => {
        const { roof, wall } = paint(rng);
        const height = 0.165 + shift(rng, 0.015);
        const tone = index % 2;
        return (
          <At x={index * 0.13 - 0.2} y={0}>
            <Block x={0} y={-height} width={0.13} height={height} fill={wall[tone]!} />
            <path d={`M-.006 ${-height}l.071-.08l.071 .08z`} fill={roof[tone]!} />
            <Block x={0.02} y={-0.06} width={0.035} height={0.06} fill={wood} />
            <Block x={0.075} y={-0.055} width={0.03} height={0.035} fill={glass} />
            <Block x={0.025} y={-0.125} width={0.03} height={0.035} fill={glass} />
            <Block x={0.075} y={-0.125} width={0.03} height={0.035} fill={glass} />
          </At>
        );
      })}
    </>
  ),
  hamlet: (rng) => (
    <>
      <House x={-0.17} y={-0.2} width={0.19} {...paint(rng)} />
      <House x={0.11} y={-0.22} width={0.21} {...paint(rng)} />
      <Bush x={-0.28} y={-0.03} r={0.045} />
      <House x={-0.02} y={0.02} width={0.31} {...paint(rng)} />
      <Tree x={0.23} y={0.03} scale={0.3} />
    </>
  ),
  farm: (rng) => (
    <>
      <Field x={0.2} y={0.03} tones={rng.pick(crops)} />
      <House x={-0.2} y={-0.06} width={0.3} {...paint(rng)} />
      <Tree x={-0.32} y={0.03} scale={0.26} />
      <Bush x={-0.12} y={0.05} r={0.04} />
    </>
  ),
  lakeside: (rng) => (
    <>
      <House x={-0.15} y={-0.22} width={0.2} {...paint(rng)} />
      <House x={0.13} y={-0.24} width={0.2} {...paint(rng)} />
      <Pond x={0} y={0.03} hasReeds={flip(rng)} />
    </>
  ),

  pond: (rng) => <Pond x={0} y={0} hasReeds={flip(rng)} />,
  field: (rng) => <Field x={0} y={0} tones={rng.pick(crops)} />,
  orchard: () => (
    <>
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <At x={(index % 3) * 0.16 - 0.16} y={index < 3 ? -0.16 : 0.01}>
          <Block x={-0.008} y={-0.035} width={0.016} height={0.045} fill={bark} />
          <Bush x={0} y={-0.03} r={0.058} />
          <Dot x={-0.02} y={-0.065} r={0.011} fill={fruit[0]!} />
          <Dot x={0.022} y={-0.085} r={0.011} fill={fruit[0]!} />
          <Dot x={0.01} y={-0.04} r={0.011} fill={fruit[0]!} />
        </At>
      ))}
    </>
  ),
  sheep: (rng) => (
    <>
      {[
        { x: -0.13, y: -0.15 },
        { x: 0.08, y: -0.17 },
        { x: -0.02, y: -0.03 },
        { x: 0.16, y: -0.03 },
      ]
        .slice(0, 3 + rng.int(2))
        .map(({ x, y }) => (
          <At x={x + shift(rng, 0.02)} y={y + shift(rng, 0.015)}>
            <path d="M-.02 0v.035M.02 0v.035" stroke="#4a4540" stroke-width="0.011" />
            <Dot x={0} y={-0.012} r={0.045} ry={0.031} fill={wool} />
            <Dot x={flip(rng) ? 0.046 : -0.046} y={-0.022} r={0.018} ry={0.016} fill="#4a4540" />
          </At>
        ))}
    </>
  ),
  cows: (rng) => (
    <Herd
      rng={rng}
      draw={() => {
        const [coat, patch] = rng.pick([
          ['#fbf9f2', '#4a4540'],
          ['#fbf9f2', '#4a4540'],
          ['#a9704a', '#fbf9f2'],
        ] as const);
        return (
          <>
            <path d="M-.036 0v.035M-.018 0v.035M.022 0v.035M.038 0v.035" stroke="#4a4540" stroke-width="0.01" />
            <rect x="-.05" y="-.045" width="0.1" height="0.055" rx="0.018" fill={coat} />
            <path d="M-.03-.045h.035q0 .035-.02 .032q-.02 0-.015-.032zM.02-.01q.02-.02 .03 0l-.005 .02h-.025z" fill={patch} />
            <rect x="0.044" y="-.062" width="0.036" height="0.032" rx="0.01" fill={coat} />
            <Block x={0.068} y={-0.048} width={0.014} height={0.017} fill="#dba79b" />
          </>
        );
      }}
    />
  ),
  highlands: (rng) => (
    <Herd
      rng={rng}
      draw={() => {
        const [lit, shaded] = rng.pick([
          ['#c98145', '#a96632'],
          ['#c98145', '#a96632'],
          ['#8a5636', '#6f432a'],
        ] as const);
        return (
          <>
            <path d="M-.034 0v.034M.026 0v.034" stroke={shaded} stroke-width="0.02" />
            {/* Its long coat has a ragged edge. */}
            <path d="M-.055-.03q0-.028 .03-.028h.05q.028 0 .028 .028v.04l-.012-.01l-.012 .014l-.014-.012l-.014 .014l-.014-.014l-.014 .014l-.014-.012l-.014 .008z" fill={lit} />
            <path d="M-.055-.012l.108 0v.022l-.012-.01l-.012 .014l-.014-.012l-.014 .014l-.014-.014l-.014 .014l-.014-.012l-.014 .008z" fill={shaded} />
            <path d="M.026-.076q.004 .02 .03 .02t.034-.02" stroke="#efe6cf" stroke-width="0.011" fill="none" stroke-linecap="round" />
            <path d="M.038-.06h.04l-.004 .046q-.016 .012-.032 0z" fill={lit} />
            <path d="M.044-.022h.028l-.002 .012q-.012 .008-.024 0z" fill="#dba79b" />
          </>
        );
      }}
    />
  ),
  horses: (rng) => (
    <Herd
      rng={rng}
      draw={() => {
        const [coat, mane] = rng.pick([
          ['#8d5b3c', '#4a3527'],
          ['#b98350', '#f0e2c0'],
          ['#4f4540', '#2f2a28'],
          ['#d9d5ca', '#a5a198'],
        ] as const);
        return (
          <>
            <path d="M-.038-.01l-.004 .052M-.022-.01v.052M.024-.01v.052M.036-.01l.006 .052" stroke={coat} stroke-width="0.011" />
            <path d="M-.046-.03q-.026 .01-.02 .05" stroke={mane} stroke-width="0.014" fill="none" stroke-linecap="round" />
            <path d="M-.05-.02q0-.026 .028-.026h.034l.03-.044l.012-.012l.036 .032l-.008 .014l-.024-.006l-.012 .036q0 .026-.026 .026h-.046q-.024 0-.024-.02z" fill={coat} />
            <path d="M.008-.046l.034-.05l.012-.006l-.006 .022l-.024 .036z" fill={mane} />
          </>
        );
      }}
    />
  ),
  hives: (rng) => (
    <>
      {[
        { x: -0.12, y: -0.08 },
        { x: 0.02, y: -0.1 },
        { x: -0.04, y: 0.01 },
      ].map(({ x, y }) => {
        const [lit, shaded] = rng.pick(hiveColours);
        return (
          <At x={x} y={y}>
            <Block x={-0.035} y={-0.075} width={0.07} height={0.07} fill={lit} />
            <Block x={0.012} y={-0.075} width={0.023} height={0.07} fill={shaded} />
            <path d="M-.035-.04h.07M-.03 0v-.01M.03 0v-.01" stroke={bark} stroke-width="0.008" />
            <Block x={-0.044} y={-0.09} width={0.088} height={0.018} fill={slate} />
          </At>
        );
      })}
      {Array.from({ length: 5 }, (_, index) => (
        <Dot
          x={0.11 + shift(rng, 0.05)}
          y={index * 0.028 - 0.1 + shift(rng, 0.01)}
          r={0.014}
          fill={rng.pick(petals)}
        />
      ))}
    </>
  ),
  hay: () => (
    <>
      {[
        { x: 0.07, y: -0.1 },
        { x: -0.11, y: -0.07 },
        { x: 0.05, y: 0.02 },
      ].map(({ x, y }) => (
        <At x={x} y={y}>
          <path d="M-.02-.09h.075q.03 .01 .03 .045t-.03 .045h-.075z" fill="#c4a653" />
          <Dot x={-0.02} y={-0.045} r={0.036} ry={0.045} fill="#e3cb7c" />
          <Dot x={-0.02} y={-0.045} r={0.018} ry={0.024} fill="#cfb260" />
        </At>
      ))}
    </>
  ),
  vineyard: () => (
    <>
      {[-0.15, -0.065, 0.02].map((y) => (
        <At x={0} y={y}>
          <path d="M-.19 0v-.06M-.065 0v-.06M.065 0v-.06M.19 0v-.06" stroke={bark} stroke-width="0.012" />
          <path d="M-.2-.04q.033-.045 .067-.01q.033-.045 .067 0q.033-.045 .066 0q.033-.045 .067 0q.033-.045 .067 0q.033-.035 .066 .01v.025h-.4z" fill="#3f7a4c" />
          {[-0.15, -0.085, -0.01, 0.06, 0.14].map((x) => (
            <Dot x={x} y={-0.024} r={0.013} fill="#a57fb5" />
          ))}
        </At>
      ))}
    </>
  ),
  greenhouse: () => (
    <>
      <path d="M-.15 0v-.09l.055-.07l.055 .07v.09z" fill="#d9ebe8" />
      <path d="M-.04 0v-.09h.18v.09z" fill="#b2d2cd" />
      <path d="M-.095-.16h.18l.055 .07h-.18z" fill="#c8e2dd" />
      <path d="M-.02-.01q.02-.05 .045-.01q.02-.05 .045 0q.02-.045 .05 .01z" fill={leaf[0]} />
      <path d="M-.15 0v-.09l.055-.07h.18l.055 .07v.09zM-.15-.09h.29M-.04 0v-.09l-.055-.07M.02 0v-.09l-.055-.07M.08 0v-.09l-.055-.07" stroke={wool} stroke-width="0.009" fill="none" />
      <Bush x={0.185} y={0.02} r={0.036} />
    </>
  ),
  hill: (rng) => (
    <>
      <path d="M-.29 .02q.1-.02 .15-.11q.07-.13 .16-.12q.08 .01 .13 .11q.05 .1 .14 .12q-.28 .04-.58 0z" fill="#8dba78" />
      <path d="M.02-.21q.08 .01 .13 .11q.05 .1 .14 .12q-.13 .02-.28 .02q.12-.08 .01-.25z" fill="#6c9d60" />
      <Tree x={-0.01} y={-0.18} scale={0.27} />
      {flip(rng) ? <Bush x={-0.17} y={-0.01} r={0.035} /> : <Bush x={0.16} y={0.01} r={0.035} />}
    </>
  ),
  flowers: (rng) => (
    <>
      {Array.from({ length: 11 }, () => {
        const angle = (rng.int(100) / 100) * 2 * Math.PI;
        const away = Math.sqrt(rng.int(100) / 100);
        return (
          <Dot
            x={Math.cos(angle) * away * 0.18}
            y={Math.sin(angle) * away * 0.11 - 0.08}
            r={0.017}
            fill={rng.pick(petals)}
          />
        );
      })}
      <Bush x={0.17} y={-0.1} r={0.04} />
    </>
  ),
  wood: (rng) => {
    const Sort = flip(rng) ? Tree : Pine;
    return (
      <>
        <Sort x={0.12} y={-0.1} scale={0.31 + shift(rng, 0.03)} />
        <Sort x={-0.14} y={-0.07} scale={0.32 + shift(rng, 0.03)} />
        {flip(rng) ? <Sort x={0.02} y={0.05} scale={0.34} /> : <Bush x={0} y={0.03} r={0.05} />}
      </>
    );
  },
  bushes: () => (
    <>
      <Bush x={0.1} y={-0.08} r={0.05} />
      <Bush x={-0.09} y={-0.06} r={0.065} />
      <Bush x={0.02} y={0.02} r={0.055} />
    </>
  ),
  rocks: () => (
    <>
      <path d="M-.15 0l.02-.09l.06-.04l.06 .06l.02 .07z" fill={stone[0]} />
      <path d="M-.07-.13l.06 .06l.02 .07h-.06z" fill={stone[1]} />
      <Bush x={0.11} y={-0.01} r={0.055} />
    </>
  ),

  pines: (rng) => (
    <>
      <Pine x={0.07} y={-0.03} scale={0.25 + shift(rng, 0.03)} />
      <Pine x={-0.06} y={0.02} scale={0.25 + shift(rng, 0.03)} />
      {flip(rng) && <Bush x={0.09} y={0.035} r={0.032} />}
    </>
  ),
  cypresses: (rng) => (
    <>
      {[-0.09, 0, 0.09].slice(rng.int(2)).map((x) => {
        const height = 0.21 + shift(rng, 0.03);
        return (
          <At x={x} y={shift(rng, 0.015)}>
            <Block x={-0.008} y={-0.03} width={0.016} height={0.04} fill={bark} />
            <path d={`M0 ${-height}q.05 ${height * 0.6} .03 ${height - 0.02}h-.06q-.02 ${-height * 0.4} .03 ${0.02 - height}z`} fill="#4a7d4f" />
            <path d={`M0 ${-height}q.05 ${height * 0.6} .03 ${height - 0.02}h-.03z`} fill="#3c6942" />
          </At>
        );
      })}
    </>
  ),
  palms: (rng) => {
    const lean = flip(rng) ? 1 : -1;
    return (
      <>
        <Palm x={-0.06 * lean} y={-0.01} scale={0.27 + shift(rng, 0.02)} lean={lean} />
        {flip(rng) && <Palm x={0.05 * lean} y={0.02} scale={0.18} lean={lean} />}
        <Tuft x={-0.02 * lean} y={0.025} fill={leaf[0]} />
      </>
    );
  },
  birches: (rng) => (
    <>
      {[
        { x: 0.08, y: -0.02, height: 0.18 },
        { x: -0.04, y: 0.02, height: 0.2 + shift(rng, 0.02) },
      ].map(({ x, y, height }) => (
        <At x={x} y={y}>
          <Block x={-0.009} y={-height * 0.7} width={0.018} height={height * 0.7} fill="#ece9de" />
          <path d="M-.009-.03h.009M0-.06h.009" stroke="#6b6660" stroke-width="0.008" />
          <Dot x={0} y={-height * 0.78} r={0.055} ry={0.08} fill="#9cbf62" />
          <Dot x={-0.015} y={-height * 0.9} r={0.032} ry={0.045} fill="#b4d07c" />
        </At>
      ))}
    </>
  ),
  blossom: (rng) => (
    <>
      <Tree x={0} y={0.01} scale={0.32 + shift(rng, 0.03)} fill={rng.pick(['#e3a9b8', '#efc6cf', '#f1e4dc'])} />
      {[0, 1, 2, 3].map(() => (
        <Dot x={shift(rng, 0.1)} y={0.015 + shift(rng, 0.015)} r={0.009} fill="#efc6cf" />
      ))}
    </>
  ),
  autumn: (rng) => (
    <>
      <Tree x={0} y={0.01} scale={0.31 + shift(rng, 0.03)} fill={rng.pick(['#d09a45', '#c27a48', '#b9a54c'])} />
      <Bush x={0.13} y={0.025} r={0.036 + shift(rng, 0.005)} />
    </>
  ),
  blooms: (rng) => {
    const colour = rng.pick(petals);
    return (
      <>
        {[
          { x: -0.06, y: -0.01, r: 0.06 },
          { x: 0.07, y: 0.015, r: 0.05 },
        ].map(({ x, y, r }) => (
          <At x={x} y={y}>
            <Bush x={0} y={0} r={r} />
            {[-0.6, 0.1, 0.65, -0.15].map((at, index) => (
              <Dot x={at * r} y={(index % 2 ? -0.95 : -0.4) * r} r={0.012} fill={colour} />
            ))}
          </At>
        ))}
      </>
    );
  },
  grass: (rng) => {
    const fill = rng.pick(['#a9c26a', '#c3c477', leaf[1]]);
    return (
      <>
        <Tuft x={0.05} y={-0.045} fill={fill} />
        <Tuft x={-0.07} y={-0.02} fill={fill} />
        <Tuft x={0.01} y={0.02} fill={fill} />
        {flip(rng) && <Tuft x={0.09} y={0.015} fill={fill} />}
      </>
    );
  },
  boulders: (rng) => (
    <>
      {[
        { x: -0.06, y: 0, r: 0.055 },
        { x: 0.05, y: -0.03, r: 0.04 },
        { x: 0.07, y: 0.02, r: 0.028 },
      ].map(({ x, y, r }) => (
        <At x={x + shift(rng, 0.012)} y={y}>
          <path d={`M${-r} 0q0 ${-r * 1.3} ${r} ${-r * 1.3}t${r} ${r * 1.3}z`} fill={stone[0]} />
          <path d={`M0 ${-r * 1.3}q${r} 0 ${r} ${r * 1.3}h${-r * 0.9}q${r * 0.3} ${-r * 0.7}${-r * 0.1} ${-r * 1.3}z`} fill={stone[1]} />
        </At>
      ))}
    </>
  ),
  log: () => (
    <>
      <path d="M-.1-.05h.13v.05h-.13z" fill="#87684c" />
      <Dot x={0.03} y={-0.025} r={0.016} ry={0.026} fill="#d8bd92" />
      <path d="M-.07-.05v-.02l-.02-.012" stroke="#87684c" stroke-width="0.014" fill="none" />
      <path d="M.075 .02v-.045h.05v.045z" fill={bark} />
      <Dot x={0.1} y={-0.025} r={0.025} ry={0.011} fill="#d8bd92" />
      <Tuft x={-0.1} y={0.015} fill={leaf[1]} />
    </>
  ),
  toadstools: (rng) => (
    <>
      {[
        { x: -0.04, y: 0, r: 0.032 },
        { x: 0.03, y: -0.03, r: 0.024 },
        { x: 0.035, y: 0.018, r: 0.02 },
      ].map(({ x, y, r }) => (
        <At x={x} y={y}>
          <Block x={-r * 0.3} y={-r * 1.2} width={r * 0.6} height={r * 1.2} fill="#efe6cf" />
          <path d={`M${-r} ${-r}q0 ${-r * 1.2} ${r} ${-r * 1.2}t${r} ${r * 1.2}z`} fill="#c4574a" />
          <Dot x={-r * 0.3} y={-r * 1.6} r={0.006} fill={wool} />
          <Dot x={r * 0.4} y={-r * 1.4} r={0.005} fill={wool} />
        </At>
      ))}
      <Tuft x={0.09 + shift(rng, 0.01)} y={0.01} fill={leaf[1]} />
    </>
  ),
  tree: (rng) => <Tree x={0} y={0.02} scale={0.32 + shift(rng, 0.05)} />,
  thicket: (rng) => (
    <>
      <Tree x={0} y={0.01} scale={0.3 + shift(rng, 0.03)} />
      <Bush x={0.13} y={0.025} r={0.04 + shift(rng, 0.005)} />
    </>
  ),
  bush: (rng) => <Bush x={0} y={0} r={0.043 + shift(rng, 0.008)} />,
  shrubs: (rng) => (
    <>
      <Bush x={0} y={0} r={0.045 + shift(rng, 0.006)} />
      <Bush x={0.1} y={0.035} r={0.04 + shift(rng, 0.006)} />
    </>
  ),
};
