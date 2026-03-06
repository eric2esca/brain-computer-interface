const data = JSON.parse(require('fs').readFileSync('data/training.json','utf-8'));
const counts = {};
data.samples.forEach(s => counts[s.label] = (counts[s.label]||0)+1);
console.log('Label counts:', counts);
console.log('Total:', data.samples.length);
console.log('Feature vector size:', data.samples[0].features.length);

const labels = ['neutral','left','right','up','down','click'];
const bands = ['delta','theta','alpha','beta','gamma'];

// --- Per-label band power means ---
console.log('\n=== MEAN BAND POWER (channels: CP3 C3 F5 PO3 PO4 F6 C4 CP4) ===');
for (const label of labels) {
  const samples = data.samples.filter(s => s.label === label);
  if (samples.length === 0) { console.log('\n'+label.toUpperCase()+': no data'); continue; }
  const n = samples[0].features.length;
  const mean = new Array(n).fill(0);
  for (const s of samples) s.features.forEach((v,i) => mean[i] += v);
  mean.forEach((_,i) => mean[i] /= samples.length);

  console.log('\n' + label.toUpperCase() + ' (n=' + samples.length + ')');
  bands.forEach((b, bi) => {
    const vals = mean.slice(bi*8, bi*8+8).map(v => v.toFixed(3)).join('  ');
    console.log('  ' + b.padEnd(6) + vals);
  });
}

// --- Asymmetry analysis: C3(1) vs C4(6) per band ---
// This is the key motor asymmetry. Left hand squeeze should desync C4 more than C3.
console.log('\n=== MOTOR ASYMMETRY: C4-C3 / (C4+C3) per band ===');
console.log('(positive = more C4 activity, negative = more C3 activity)');
console.log('(left command should show negative, right should show positive ideally)\n');
console.log('         ' + bands.map(b => b.padEnd(9)).join(''));
for (const label of labels) {
  const samples = data.samples.filter(s => s.label === label);
  if (samples.length === 0) continue;
  const n = samples[0].features.length;
  const mean = new Array(n).fill(0);
  for (const s of samples) s.features.forEach((v,i) => mean[i] += v);
  mean.forEach((_,i) => mean[i] /= samples.length);

  const asymmetries = bands.map((_, bi) => {
    const c3 = mean[bi*8 + 1]; // C3
    const c4 = mean[bi*8 + 6]; // C4
    const sum = c3 + c4;
    return sum > 0 ? ((c4 - c3) / sum).toFixed(4) : '0.0000';
  });
  console.log(label.padEnd(9) + asymmetries.map(v => v.padStart(9)).join(''));
}

// --- Feature variance check ---
// Low variance = feature isn't helping distinguish classes
console.log('\n=== FEATURE USEFULNESS (std across class means) ===');
console.log('Higher = more useful for distinguishing commands\n');
const allMeans = {};
for (const label of labels) {
  const samples = data.samples.filter(s => s.label === label);
  if (samples.length === 0) continue;
  const n = samples[0].features.length;
  const mean = new Array(n).fill(0);
  for (const s of samples) s.features.forEach((v,i) => mean[i] += v);
  mean.forEach((_,i) => mean[i] /= samples.length);
  allMeans[label] = mean;
}
const labelList = Object.keys(allMeans);
if (labelList.length > 0) {
  const n = allMeans[labelList[0]].length;
  const featureVariance = new Array(n).fill(0);
  // Compute std of each feature across class means
  const featureMean = new Array(n).fill(0);
  labelList.forEach(l => allMeans[l].forEach((v,i) => featureMean[i] += v));
  featureMean.forEach((_,i) => featureMean[i] /= labelList.length);
  labelList.forEach(l => allMeans[l].forEach((v,i) => featureVariance[i] += (v-featureMean[i])**2));
  featureVariance.forEach((_,i) => featureVariance[i] = Math.sqrt(featureVariance[i]/labelList.length));

  // Top 10 most useful features
  const indexed = featureVariance.map((v,i) => ({i, v})).sort((a,b) => b.v-a.v).slice(0,10);
  const channelNames = ['CP3','C3','F5','PO3','PO4','F6','C4','CP4'];
  indexed.forEach(({i,v}) => {
    let name;
    if (i < 40) {
      name = bands[Math.floor(i/8)] + '_' + channelNames[i%8];
    } else {
      const ai = i - 40;
      const pairs = ['C3vC4','CP3vCP4','F5vF6','PO3vPO4'];
      name = 'asym_' + bands[Math.floor(ai/4)] + '_' + pairs[ai%4];
    }
    console.log('  feature['+String(i).padStart(2)+'] '+name.padEnd(22)+' std='+v.toFixed(4));
  });
}
