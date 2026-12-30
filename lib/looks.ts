/** One channel of a photo, 0 to 1, row by row. */
type Plane = Float32Array;
/** Sizes below are for a photo 960 wide, times `s`. `random` gives the same grain every time, so the page and the saved file match. */
type Photo = { r: Plane; g: Plane; b: Plane; w: number; h: number; s: number; random: () => number };

const each = (n: number, value: (i: number) => number): Plane => {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = value(i);
  return out;
};
const plane = (like: Plane, value: (v: number, i: number) => number): Plane => {
  const out = new Float32Array(like.length);
  for (let i = 0; i < out.length; i++) out[i] = value(like[i], i);
  return out;
};
/** 0 below `low`, 1 above `high`, and an S in between. */
const ramp = (low: number, high: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const luma = ({ r, g, b }: Photo) => plane(r, (v, i) => 0.3 * v + 0.59 * g[i] + 0.11 * b[i]);

/** Averages along one direction with a sliding window, so a wide blur costs the same as a narrow one. */
function slide(from: Plane, to: Plane, lines: number, length: number, line: number, step: number, reach: number) {
  const size = 2 * reach + 1;
  for (let n = 0; n < lines; n++) {
    const start = n * line;
    const last = start + (length - 1) * step;
    let sum = 0;
    for (let i = -reach; i <= reach; i++) sum += from[Math.min(last, Math.max(start, start + i * step))];
    for (let i = start, add = start + (reach + 1) * step, drop = start - reach * step; i <= last; i += step, add += step, drop += step) {
      to[i] = sum / size;
      sum += from[add > last ? last : add] - from[drop < start ? start : drop];
    }
  }
}
function weigh(from: Plane, to: Plane, lines: number, length: number, line: number, step: number, sigma: number) {
  const reach = Math.ceil(sigma * 2.5);
  const weights = each(2 * reach + 1, (i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
  const total = weights.reduce((a, v) => a + v, 0);
  for (let n = 0; n < lines; n++)
    for (let i = 0; i < length; i++) {
      let sum = 0;
      if (i >= reach && i < length - reach) for (let k = 0, at = n * line + (i - reach) * step; k < weights.length; k++, at += step) sum += weights[k] * from[at];
      else for (let k = 0; k < weights.length; k++) sum += weights[k] * from[n * line + Math.min(length - 1, Math.max(0, i + k - reach)) * step];
      to[n * line + i * step] = sum / total;
    }
}
/** A soft blur. Three slides are close enough to the real curve once it is wide. */
function blur(p: Plane, w: number, h: number, across: number, down = across): Plane {
  let from = p;
  for (const [lines, length, line, step, sigma] of [[h, w, w, 1, across], [w, h, 1, w, down]] as const) {
    if (sigma < 0.2) continue;
    if (sigma < 2.5) {
      const to = new Float32Array(p.length);
      weigh(from, to, lines, length, line, step, sigma);
      from = to;
      continue;
    }
    const reach = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
    for (let i = 0; i < 3; i++) {
      const to = new Float32Array(p.length);
      slide(from, to, lines, length, line, step, reach);
      from = to;
    }
  }
  return from;
}

/** Specks about `size` wide, as strong on average as 1. */
function grain({ w, h, random }: Photo, size: number, columns = w, rows = h): Plane {
  const p = blur(each(columns * rows, () => random() + random() + random() - 1.5), columns, rows, columns > 1 ? size : 0, rows > 1 ? size : 0);
  const spread = Math.sqrt(p.reduce((sum, v) => sum + v * v, 0) / p.length) || 1;
  return plane(p, (v) => v / spread);
}

/** Brings dim faces up and bright ones down, so nobody turns into a blot of ink. */
function even(p: Plane, { w, h, s }: Photo): Plane {
  const around = blur(p, w, h, 60 * s);
  return plane(p, (v, i) => Math.min(1, v * (0.52 / (around[i] * 0.55 + 0.234)) ** 0.6));
}
const sharpen = (p: Plane, { w, h, s }: Photo, much: number, size: number) => {
  const soft = blur(p, w, h, size * s);
  return plane(p, (v, i) => v + much * (v - soft[i]));
};

/** Long hair-thin scratches and short bits of dust, as light. */
function scratches({ w, h, s, random }: Photo, long: number, dust: number): Plane {
  const p = new Float32Array(w * h);
  const line = (x: number, y: number, length: number, angle: number, light: number, wander: number) => {
    for (let t = 0; t < length; t++) {
      x += Math.cos(angle) + (random() - 0.5) * wander;
      y += Math.sin(angle);
      const left = Math.floor(x);
      const row = Math.round(y);
      if (left < 0 || left >= w - 1 || row < 0 || row >= h) continue;
      p[row * w + left] = Math.max(p[row * w + left], light * (1 - (x - left)));
      p[row * w + left + 1] = Math.max(p[row * w + left + 1], light * (x - left));
    }
  };
  for (let i = 0; i < long; i++) line(random() * w, random() * h * 0.6, h * (0.15 + 0.75 * random()), Math.PI / 2, 0.25 + 0.5 * random(), 0.5);
  for (let i = 0; i < dust; i++) line(random() * w, random() * h, 2 + 12 * s * random(), random() * Math.PI * 2, 0.4 + 0.6 * random(), 0.3);
  return blur(p, w, h, 0.6 * s);
}

/** What two real films do to each color, as 9 steps of red, green and blue. Made with Spectral Film LUT (MIT, github.com/JanLohse/spectral_film_lut) from the films' data sheets, then warmed. */
const FILMS = {
  album: "MSEVNCgmNzBKUDxwOkiKPlyiR3C0XYPBaZPKMjEZMzotMkZVM1B3TF+NU26iUX+2YZLEbZ/OOk0cOlc3LGFfQW+CS3mWVYOnfJa5ZJzEcqzQUW0ePnRAToRuO4mKXZagZ56wb6a9i7HJjrjRaYkgaJRNWZx3Z6WUZaqmgbS4jLzFksHOm8fUbpsni65Ze7SDhbuch8CuisS8n8zKp9HTqdTZeK41psJkocqOk8qip9K1pdTDp9fNtd3XvODdjL9Hp81wudiXs9qrrtu5u+DIu+LSvOTZxejgn8xXoNN8yeGexeOxvOS+w+fLyerVyuvdy+zhRSYWUC0nYDlQfEd2flSOYmSmbXi4e4vFh5rORTcZTUEvWlBaYFx9b2mSmXumdoe5fpnIi6bRS1McWF84W2xkYXiGcISbcoyrnZ28nqjJj6/RZnMdYH1Bb4xxapOOdZuih6WziazAl7XLucHUfo8efZpNcqF5h6yXfbCokbm5oMDHosXQp8rWj6QkmbJakLmFlb+enMSwl8e9qc/Ls9TUtdfanbgzrcVmq8yPn82ksNS2rtbErtnOu97YxOLeqcdGtNFxv9qYu9ystd26w+LJv+PTwebayungstFXstd9zeKfyuWywuW/yOjMzuvWzuzdzu3icy0UczMnkUFVl0x4smGTnm2okYC8m5PIo6HRbkAYc0owfVdak2eCnXSWtoWsuZK8np/KpazUdl0ac2c4f3VmkIOKmI6fopivq6K/ybDLtrfUfXoceIRDkJR0kpyRm6WmoKy1qbTEp7nNyMXWmpYekKBPj6h6orOaobirpL27scXItsrSts7Yr6wmqLZcpL6GpsOfscmyrczAs9HMwNfWxNvcu780t8hot8+Pr9Glu9e4vdrFudzPw+DZzeTfws1IwNR0x9uZxN6tvt+8zOTKyebUyOfbz+rhyNdZxt1/0uSg0eayy+fBz+rN1+3X0+3e0+/inTISmDorq0ZXtVR8t2OUzHmruYa9s5nLuKfTlEYVnlIxnl5btG+FvX2bw4ms2ZzAy6bMvbDVnWYXo3I6on1pqYiKtpWivqCzx6nB2bbP3r3Wo4QbpI9FpZp0rKKTtquou7K5v7rGysLQ0MnYqZwiqadTo659tricuL2uv8S+wcnKyM/Uz9TavLErtbpessKItsegws60wtHCxdbOy9rX0d7dzsQ4x8tqwdKRwNWnx9q5zd7Hy+DRzOLZ1ebg19JLz9h2z96bzeCtyeK91ObM1ejV0+rc1Ozi29tc2OCC2OWh2Oiy1OnC1uvO3+/Y3O/f2fDjszUUvEAuvUxfzl6DzmqXznqr25C/0J7Ny6zVr0wTvFo0t2VixHOF1YSe1pCw3Z6/5q7P27XWtmwUu3g+vYRtv46LzJuk16a22a/E47rQ68TZv4scv5ZIwqF2wqiVx6+o0bi72MDJ2sbS3szZwaIjw61WwLWAxrydycKv0Mi/1c7N2dTW29jcxrYxxL9iwseLxMuh0NG20tXE19rQ2t7Z2+Hf0sdC0c9uy9WUy9io09262OHJ2uPT3Obb3ujh39VR3dt61+Cd1uKv1uW+3ujN4OvX3+3e3+7j595h5OOF4eei3um03evD3e3P5fDZ5PHg5PLkwjgVzUYw0FRm1GCC3HKa3YGv3pG/5qTO4rDXxFIW0WE4025q1XqK4Yui45ay46PD66/O77zZyXEV0H5A1Ytx0ZSP2Z6j5au557TH6LzR78bZ0I8b0ptK1qZ71a2Y17Op3ru85sTL6MvV6tDb1acl2LNZ17uE18Ge2MWx3MvA49LP5tfY6Nve2Loz2cRl2MyN1dCj3NW33djF4tzR5uHb5+Tg28tJ2NJ029mX1duq3N+64uPK4+XU5ujd6Ovi4tha4d6B3uKe3eSw3ue/5erN5+3X6O/f6fDk6eBm6OWK5umk4+u14+3E5O/P6/La6/Ph6/Tlzj0X10023Ftm32uJ5nqe54Wu55jD6abO7rPX1FgZ3Wc74XZt4IKO542j7p+47qfE67PR87zX2ncX3oNE45F24ZqT5aOn66658bnJ8cHT8sfa4JQb4J9N46p/5bGa47es57687sfN8s/X8tPd5Kwq5bZZ47+I58Wg5cmz5s3B6tPO79rZ8d7g57836Mhp5c+R59Sm5te459vG6t7S7uPb7+bi6M9L59Z259yZ59+s5eK86uXL6ufV7erd8O3j6ttg6OCF5+Sh5+ey5OnA6uzO7e7Y7vDg8PLl7ONv6+eQ6+qm6u236O7F6fDQ8PPb8PTh8fXm2EMZ3lI55WRr53KN6n+g75C175rA76zR8LbY3l0b5Gw+6n5z7ImT7ZWo86O59K3H9LfS8cDb5Hsb6IhH7Zh77qGY7Kiq8bG79r7M98TU98vc7Jkh6aNS7a6C8Lad7buv78G+8sjM+NLY+Nfe77Au7blb7cGK78ij78y17tDD8NXP9dza+OHh8cM+78ts79KS79ap8Nq6793I8ODS8+Tb9ujj8tJQ8Nl68d6c8OKu8eS+8OfM8enW8uve9O7k8t1k8eKH8eaj8em07+vC7+3O8/DZ8/Hg9PPl8uV28umS8Oyo8e+58PDG7vHR8/Tb9PXi9fbn30sb41g86m5z63aM74im8ZKz9KHD9K3P9Lra5WMc6XFF74N28Y6T85yr9KS5+LPK97jR+MPb64Af7o1O85x+9KWZ862u9ba/+cDM+sjX+s3c8p0m8KZY9LGF9bmf9b+y88TA98vO+9TZ+9jf9rMz87tg8sOM9cql9s+29NPF9dfQ99za++Li98VE9c1u9dOT9Niq99y79d/J9eLT9+Xb+enj+NRW9tt+9+Cc9eOw9ua/9ujN9urX9+ze9+7k+N9p9+SK9+ik9uu29+3E9u/Q9vHa9/Lh+PTm+Od69+qU9u6q9/C69/LH9fPS9vTb+Pbj+Pfn",
  dreamy: "ODYzPEBUP0p0TVaRSGOvPnLFSoDRUI3aVJXfP0w4QFZYQGB6RWqXR3OtZYDATYnPVZjcV5/hSmQ9Tm9fSXd+T4CdVImzVJDCcZvOYqHZW6bfXnxDVYRjX46GVpSgZJy4aaPHbKnSc6/ajbbfcpJKbppsbaGKcailbay6e7PLgrnVhL3diL/hgKNOhqxyfLGQh7eqhbu+hr/Mk8XYm8ngnMvjha9UnLt6mcCYkMOtoMnCnsvPn87ZqdPhr9Xlkrtcq8Z/r8ydqc+zqtLEstbSstjbs9ritdzmm8FirMqCuNKgtdW3sNfGudvTut3cu9/ju+DnVjw1W0ZUZlJ5bl2ThWyuanjGZofUa5Tdb5viVlI4XF1aZWh+Z3Gab3uwgobBgZLRb53ec6XjXWk+Z3RgaH2Ba4afcI61dpbFep7Qm6raiq3gboBEbYlkdpOIdJqidaC5gKjJga3ThLPblrjgg5ZLf55sfqWLhqyogbC7irbLlbzWlsDemMPikKZPk69zjrSRlbqrl7+/k8LNn8fYqMzgqc3knbVWp717pMKYncWuq8vDqc7QqNDZsdTittbmqMBgs8iAts6estG1stTFutjSt9nbuNziut3nrsZluM2DvtOhu9a4ttjGv9zTwN7cwODjwOHneUM2ektUjVp9kWWaonOyo3/Fj43Vi5rgjqHkelo6fGNcgG18jHmekoO0oY7Fs5nRnaPekqnkf3E/fXpgg4ODjI2gj5W4k53HmaTSs6/bu7TghIZGgY5lj5mKkJ+klae7l63Kn7PVn7jdnbvhlZpLkKJtkqmLnbGpnba9nrrMp8DXrMXfrMfjpqtQobJ1obiSpr6sq8PBqcbOq8rZtc7httDltLlZs8B9sMWXrcivts3Et9DRtNLaudbivtjmvMVivMqCvs+evNO1u9bGwtnTwdvcv93jwN7nwMpowM+FxdWjwti4vtrIxt3UyODdxuHkxuLnnUk5mFNcpl9+sWycsXi1v4XGuZPVrKDhqqflmGA8nmpen3N9q3+gtIq4tpLGx6DUxajdvq/knHdBooFjoYmFppGgrpu7tKPKuKrUxLTey7nioo1HopVopZ2KqaWlr6y8s7LMtbjXvL7eu8Dipp9Npqhwpa2MsbWqs7q/t7/OuMPYvMjgvsrkta9Ur7Z3sLyTtcGsusbCu8rPvc3Zv9DiwtLlw71cvsN9u8eYu8uwwdDFw9PSw9Xaw9jixtrnzMhlyM2DxdGfxdW1xNfGy9vUy93cyt/jyODnz81ry9GGy9akytm3yNzIzt/U0eHez+PkzuTotk87uVtku2aFx3OjyH22xInJ0pbUzKXhw6rltGY9unFjtnmDvoOfyo+6y5jJzqHT26/f2LPkt3xAuYZnuo+Iu5agwp+7yqjMzLDW0Lfd2b3jvJJIu5trvaKLvamnwK+8x7fNyrzYzMHgz8TjvaVPv61yvLKOwbmrwr3AxsLOysfZzcvhzM3lwLNYwLp5v7+VwcSsx8nDyczQzNDaztPiztXmycBhyMV/xcqbxs6xy9LFztXSz9jb0dvj0tzn1Mpq0s+FzdOizte2ztnG1N3U1d/d1eHk1OLo2dBv19SJ09il0tu40t7I1eDV2ePe2OXl2eboxVM7zGFkzGyL0Xai14O72I3J1JrW3aff3K/lxWo+zHZmzH+Jzoij15S82p3K26bW3q/e5LbjxoBCyotpzZOKy5qj0KK52azN3LTY3brf3r7jy5ZIy59tz6eOzq2qz7O807nN2sDZ28Xh3cjlzqlQz7B00LeRz7ys0MDA08XO2Mra2s7i3NHm0LZY0b170cOXz8eu1MzE1M/R19La29bj29fn08Nk0ciC082dz9Cy1NTF2NfT2trc3N3k3t/o2M1v2NGJ1dWj1di31tvH3N/V3eHe3uPl3+To3dJz3NaM2tqm2N262d/J3OLV4OXf4Obl4efp0lpA2Gdn2nKM3H6q4Ym94ZHJ4Z/Y4Krh5q7j1HBE2ntp3IWN2o6p4Je+5qPP5arW47Th57fk1YVG2o9s3JiO2p+o3aa84a7M57jZ577h58Hk2JpJ2aJu3KqR3bGr3La+3rvM48La58ji58vm26xT3bN03LqV3r+u3cTD3sfO4czZ5NHj5tPn3bpb38F93caZ38qw3s7E39HR4dTb5Njj5drn38Vl38uD39Cf39O03tbG4tnU4tzc5N7k5uDo4c9y4NOM4Nel4Nu53d3I4uDU5OLe5eTl5ubo49R44tiQ4duo4d+84OHK4+PV5+bf5ufm5+jp22BE32xq43iN5ISu5Yy+6ZnN6aDV6K/i5bbo33VK4n9q5YqP5pSv553C66bP7K7Z7Lbg67zm4IpM45Nt5p2R5qSt5arA6bLO7bva7cDh7sTm5J5O46Vx5q6T57Su5brC577N6cPZ7crj7s3m5q9V5rZ15ryX58Kw58bE58rP6M3Z69Lj7dXn571f58N+58ib58yz6NDF6NPT6Nbb6tnj69vo6cho6c2G6dKh6NW26NjH6NvU6d3d6uDk6+Hn6dFz6dWM6dmm6d266N/J6OHV6+Tf6+bl6+fp6tZ66tqR6d2p6eG96OPL6OXV6+ff6+jm7Onp32NF4m9q5nuP6Iat6ZHB7JrN7KPW7K7g7Lfn43hL5YFr6Y2R6Zav6qDE7KbO77Ha7rbf773l5Y1P55Vv6p+T66ev6a3C7LTQ77za8MLi8MXl6aBS56d067CV67av6rvC6r/O7MXZ8Mzk8c7n67FX6rd26r2X68Oy68fE6svR687Z7dPi79bo7L9i68R+68mb68617NHG69TT69fb7Nni7tvn7cpr7M6H7dOi7Na37dnI7NzU7N7d7eDk7eLo7tJ17daN7dqn7N677ODK7OLV7eXf7ebl7ufp7td77dqS7d6q7eG+7eTM7OXW7eff7unm7urp",
};
function expose(photo: Photo, film: keyof typeof FILMS) {
  const table = Uint8Array.from(atob(FILMS[film]), (c) => c.charCodeAt(0));
  const { r, g, b } = photo;
  for (let i = 0; i < r.length; i++) {
    const x = Math.min(1, Math.max(0, r[i])) * 8;
    const y = Math.min(1, Math.max(0, g[i])) * 8;
    const z = Math.min(1, Math.max(0, b[i])) * 8;
    const [x0, y0, z0] = [Math.min(7, x | 0), Math.min(7, y | 0), Math.min(7, z | 0)];
    let red = 0, green = 0, blue = 0;
    for (let corner = 0; corner < 8; corner++) {
      const dx = corner >> 2, dy = (corner >> 1) & 1, dz = corner & 1;
      const much = (dx ? x - x0 : 1 - x + x0) * (dy ? y - y0 : 1 - y + y0) * (dz ? z - z0 : 1 - z + z0) / 255;
      const at = ((x0 + dx) * 81 + (y0 + dy) * 9 + z0 + dz) * 3;
      red += much * table[at];
      green += much * table[at + 1];
      blue += much * table[at + 2];
    }
    r[i] = red;
    g[i] = green;
    b[i] = blue;
  }
}

/** The same picture at another size. Shrinking averages, growing blends. */
function resize(p: Plane, w: number, h: number, toW: number, toH: number): Plane {
  const from = toW < w ? blur(p, w, h, (w / toW) * 0.4) : p;
  return each(toW * toH, (i) => {
    const x = Math.min(w - 1, Math.max(0, (((i % toW) + 0.5) * w) / toW - 0.5));
    const y = Math.min(h - 1, Math.max(0, ((Math.floor(i / toW) + 0.5) * h) / toH - 0.5));
    return sample(from, w, h, x, y);
  });
}
function sample(p: Plane, w: number, h: number, x: number, y: number) {
  const x0 = Math.min(w - 1, Math.max(0, Math.floor(x)));
  const y0 = Math.min(h - 1, Math.max(0, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = Math.min(1, Math.max(0, x - x0));
  const fy = Math.min(1, Math.max(0, y - y0));
  return (p[y0 * w + x0] * (1 - fx) + p[y0 * w + x1] * fx) * (1 - fy) + (p[y1 * w + x0] * (1 - fx) + p[y1 * w + x1] * fx) * fy;
}
function put(photo: Photo, r: Plane, g: Plane, b: Plane) {
  photo.r.set(r);
  photo.g.set(g);
  photo.b.set(b);
}

/** Black and white straight from the chemicals: glowing whites, uneven developer, a dark worn edge. */
function coin(photo: Photo) {
  const { w, h, s } = photo;
  let p = blur(even(luma(photo), photo), w, h, 1.1 * s);
  p = plane(sharpen(p, photo, 0.35, 14), (v) => ramp(0.02, 0.93, v) ** 0.92);
  const glow = blur(p, w, h, 9 * s);
  const specks = grain(photo, s);
  const rows = grain(photo, 14 * s, 1, h);
  const columns = grain(photo, 5 * s, w, 1);
  const wear = grain(photo, 30 * s);
  const marks = scratches(photo, 3, 10);
  p = plane(p, (v, i) => {
    const x = i % w;
    const y = Math.floor(i / w);
    const edge = Math.min(x, w - x, y, h - y) + 10 * s * wear[i];
    const lit = Math.max(v, 0.6 * glow[i] + 0.4 * v) + 0.03 * specks[i] + 0.025 * rows[y] + 0.02 * columns[x];
    return Math.min(1, Math.max(0, lit * (0.72 + 0.28 * ramp(0, 60 * s, edge)) + 0.5 * marks[i]));
  });
  put(photo, plane(p, (v) => 0.07 + v * 0.91), plane(p, (v) => 0.055 + v * 0.89), plane(p, (v) => 0.05 + v * 0.83));
}

/** A tape: half the detail, color that smears to the right, rows that slip, and a torn bottom. */
function tape(photo: Photo) {
  const { random } = photo;
  const [w, h] = [photo.w / 2, photo.h / 2];
  const s = photo.s;
  const [r, g, b] = [photo.r, photo.g, photo.b].map((p) => resize(p, photo.w, photo.h, w, h));
  let y = blur(plane(r, (v, i) => 0.299 * v + 0.587 * g[i] + 0.114 * b[i]), w, h, s, 0.3 * s);
  const red = blur(plane(r, (v, i) => (v - y[i]) * 0.713), w, h, 4.9 * s, 0.9 * s);
  const blue = blur(plane(b, (v, i) => (v - y[i]) * 0.564), w, h, 4.9 * s, 0.9 * s);
  const soft = blur(y, w, h, 2.2 * s, 0.3 * s);
  const small = { ...photo, w, h };
  const specks = grain(small, 0.6 * s);
  y = plane(y, (v, i) => (v + 0.9 * (v - soft[i])) * 0.86 + 0.07 + 0.03 * specks[i]);
  const wobble = grain(small, 1, 1, h);
  const torn = 12 * s;
  const crease = Math.round(94 * s);
  const slip = each(h, (row) => Math.round((0.45 * wobble[row] + (row > h - 16 * s ? (26 * (row - h + 16 * s)) / 16 : 0) + (Math.abs(row - crease) <= 2 * s ? 5 * s : 0))));
  const out = [0, 1, 2].map(() => new Float32Array(w * h));
  for (let row = 0; row < h; row++)
    for (let x = 0; x < w; x++) {
      const at = row * w + ((x - slip[row] + 2 * w) % w);
      const late = row * w + ((x - slip[row] - Math.round(5 * s) + 2 * w) % w);
      const snow = (row >= h - torn && random() > 0.8 ? 0.35 : 0) + (Math.abs(row - crease) < s && random() > 0.72 ? 0.4 : 0);
      const light = y[at] + snow;
      const i = row * w + x;
      out[0][i] = light + 1.403 * 1.45 * red[late];
      out[1][i] = light - 0.714 * 1.45 * red[late] - 0.344 * 1.45 * blue[late];
      out[2][i] = light + 1.773 * 1.45 * blue[late];
    }
  const every = Math.max(2, Math.round(4 * s));
  const [r2, g2, b2] = out.map((p) => plane(resize(p, w, h, photo.w, photo.h), (v, i) => Math.min(1, Math.max(0, v)) * (Math.floor(i / photo.w) % every >= every / 2 ? 0.907 : 1.08)));
  put(photo, r2, g2, b2);
}

/** An early digital camera: hard flash, crunchy edges, colored noise and smeared color blocks. */
function digicam(photo: Photo) {
  const [w, h] = [Math.round((photo.w * 2) / 3), Math.round((photo.h * 2) / 3)];
  const s = photo.s;
  const small = { ...photo, w, h };
  const specks = grain(small, 0.7 * s);
  const flash = (i: number) => 1.42 - 0.75 * Math.hypot(((i % w) / w - 0.5) * 1.5, (Math.floor(i / w) / h - 0.42) * 1.6);
  const lit = [photo.r, photo.g, photo.b].map((p, c) => plane(resize(p, photo.w, photo.h, w, h), (v, i) => ramp(-0.03, 1, v * flash(i)) * [0.99, 1, 1.06][c]));
  const y = plane(lit[0], (v, i) => 0.3 * v + 0.59 * lit[1][i] + 0.11 * lit[2][i]);
  const block = Math.max(1, Math.round(4 * s));
  const out = lit.map((p) => {
    const color = blur(plane(p, (v, i) => v - y[i]), w, h, 1.6 * s);
    const blotch = grain(small, 2 * s);
    const crisp = sharpen(plane(y, (v, i) => v + 0.02 * specks[i]), small, 1.1, 1.3);
    return plane(crisp, (v, i) => v + 1.3 * color[Math.floor(Math.floor(i / w) / block) * block * w + Math.floor((i % w) / block) * block] + 0.018 * blotch[i]);
  });
  const [r, g, b] = out.map((p) => resize(p, w, h, photo.w, photo.h));
  put(photo, r, g, b);
}

/** A print from an old album: color film, a cheap lens, light that got in on the right, dust and scratches. */
function album(photo: Photo) {
  const { w, h, s } = photo;
  expose(photo, "album");
  const specks = grain(photo, 1.1 * s);
  const marks = scratches(photo, 5, 34);
  const out = [photo.r, photo.g, photo.b].map((p, c) => {
    // The edges bend, and each color bends a little differently.
    const bent = plane(p, (_, i) => {
      const u = ((i % w) - w / 2) / (w / 2);
      const v = (Math.floor(i / w) - h / 2) / (w / 2);
      const k = 1 + 0.06 * (u * u + v * v - 0.9) + (c - 1) * 0.004;
      return sample(p, w, h, u * k * (w / 2) + w / 2, v * k * (w / 2) + h / 2);
    });
    const soft = blur(bent, w, h, 5 * s);
    const glow = blur(bent, w, h, 26 * s);
    return plane(bent, (v, i) => {
      const x = i % w;
      const y = Math.floor(i / w);
      const far = ramp(0.45, 1.3, ((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (w / 2)) ** 2);
      const sharp = v * (1 - far) + soft[i] * far;
      const leak = Math.exp(-(((x / s - 979 + 40 * Math.sin(y / s / 140)) / 150) ** 2)) * (0.6 + 0.4 * Math.sin(y / s / 260 + 1)) * [0.95, 0.38, 0.08][c];
      return (1 - (1 - sharp) * (1 - 0.28 * glow[i]) * (1 - leak)) * 0.88 + [0.09, 0.06, 0.05][c] + 0.03 * specks[i] + 0.6 * marks[i];
    });
  });
  put(photo, out[0], out[1], out[2]);
}

/** Portrait film through a soft lens: whatever is bright glows. */
function dreamy(photo: Photo) {
  const { w, h, s } = photo;
  expose(photo, "dreamy");
  const specks = grain(photo, s);
  const out = [photo.r, photo.g, photo.b].map((p, c) => {
    const bright = plane(p, (v) => Math.max(0, v - 0.45) * 1.5);
    const wide = blur(bright, w, h, 30 * s);
    const near = blur(bright, w, h, 9 * s);
    const lit = plane(p, (v, i) => 1 - (1 - v) * (1 - 0.55 * wide[i]) * (1 - 0.3 * near[i]));
    const soft = blur(lit, w, h, 4 * s);
    return plane(lit, (v, i) => (v * 0.55 + soft[i] * 0.45) * [1.03, 0.985, 1][c] + 0.012 * specks[i]);
  });
  put(photo, out[0], out[1], out[2]);
}

/** Colors laid on paper. Each ink is how much covers a spot, and what color shows through it. */
function press(photo: Photo, paper: readonly number[], inks: { cover: Plane; color: readonly number[] }[]) {
  const fine = grain(photo, 1.2 * photo.s);
  const fibre = grain(photo, 9 * photo.s);
  const out = paper.map((shade, c) => plane(fine, (v, i) => inks.reduce((left, { cover, color }) => left * (1 - cover[i] * (1 - color[c])), shade * (1 + 0.018 * v + 0.012 * fibre[i]))));
  put(photo, out[0], out[1], out[2]);
}

/** Newsprint: one black ink, in dots that grow where the photo is dark. */
function news(photo: Photo) {
  const { w, h, s } = photo;
  const p = sharpen(blur(even(luma(photo), photo), w, h, 1.2 * s), photo, 0.9, 5);
  const specks = grain(photo, s);
  const turn = (Math.PI * Math.SQRT1_2) / (6 * s);
  const cover = plane(p, (v, i) => {
    const x = i % w;
    const y = Math.floor(i / w);
    const dot = (Math.cos((x + y) * turn) * Math.cos((y - x) * turn) + 1) / 2;
    const tone = ramp(0.03, 0.92, v);
    return 0.9 * Math.min(1, Math.max(0, ramp(-0.09, 0.09, dot * 0.86 + 0.07 - tone) * (1 + 0.1 * specks[i])));
  });
  press(photo, [0.9, 0.865, 0.78], [{ cover, color: [0.13, 0.12, 0.13] }]);
}

/** Two inks through two grainy stencils, the blue one a touch out of place. */
function inks(photo: Photo) {
  const { w, h, s } = photo;
  const p = blur(sharpen(even(luma(photo), photo), photo, 0.5, 8), w, h, s);
  const rough = grain(photo, 0.8 * s);
  const fine = grain(photo, 0.8 * s);
  const [x, y] = [Math.round(4 * s), Math.round(3 * s)];
  const pink = plane(p, (v, i) => 0.92 * ramp(-0.32, 0.32, 0.62 - v + 0.09 * rough[i]));
  const blue = plane(p, (_, i) => 0.92 * ramp(-0.2, 0.2, 0.33 - p[Math.max(0, Math.floor(i / w) - y) * w + Math.min(w - 1, (i % w) + x)] + 0.05 * fine[i]));
  press(photo, [0.97, 0.95, 0.9], [{ cover: pink, color: [1, 0.36, 0.42] }, { cover: blue, color: [0.12, 0.24, 0.62] }]);
}

const LOOKS = { coin, tape, digicam, album, dreamy, news, inks };
export type FilterId = keyof typeof LOOKS;

/** Remakes a photo in place. `data` is red, green, blue, alpha, and `w` and `h` are even. */
export function remake(data: Uint8ClampedArray, w: number, h: number, look: FilterId, seed: number) {
  let state = seed + 1;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const [r, g, b] = [0, 1, 2].map((c) => {
    const p = new Float32Array(w * h);
    for (let i = 0; i < p.length; i++) p[i] = data[i * 4 + c] / 255;
    return p;
  });
  LOOKS[look]({ r, g, b, w, h, s: w / 960, random });
  for (let i = 0; i < r.length; i++) {
    data[i * 4] = r[i] * 255;
    data[i * 4 + 1] = g[i] * 255;
    data[i * 4 + 2] = b[i] * 255;
  }
}
