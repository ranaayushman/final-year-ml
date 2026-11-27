// Study content for the Learn page: every concept the project uses, EE to ML.
// Each topic: what it is, the maths, where it appears in OUR project, and a viva question.

export type DemoKey = 'aliasing' | 'resolution' | 'features' | 'sigmoid'

export interface Topic {
  id: string
  title: string
  priority: 1 | 2 | 3            // 3 = almost certainly asked in the viva
  explain: string[]              // short paragraphs, plain language
  formula?: string[]             // one line per formula
  inProject: string
  viva: { q: string; a: string }
  demo?: DemoKey
}

export interface Branch {
  id: string
  title: string
  subtitle: string
  topics: Topic[]
}

export const BRANCHES: Branch[] = [
  {
    id: 'physics',
    title: 'Physics & sensors',
    subtitle: 'where vibration comes from',
    topics: [
      {
        id: 'cm',
        title: 'Why condition monitoring',
        priority: 3,
        explain: [
          'Blade faults start small and grow. Detecting them early allows a planned repair instead of a failure, which matters because blades are expensive and hard to reach.',
          'Vibration is a good signal because every fault changes the forces on the rotor, and those forces travel through the hub to a sensor on the nacelle.',
        ],
        inProject: 'The motivation chapter, and the reason Stage 1 (detection) is the most important output of the system.',
        viva: {
          q: 'Why use vibration instead of just looking at the blades?',
          a: 'Visual inspection needs people, cranes or drones, and the turbine usually has to stop. A vibration sensor watches continuously while the turbine runs, so a fault can be flagged as soon as it changes the vibration.',
        },
      },
      {
        id: '1p3p',
        title: '1P and 3P frequencies',
        priority: 3,
        explain: [
          '1P is the rotation frequency: how many turns per second. With three blades, each blade passes the tower three times per turn, giving the blade-pass frequency 3P.',
          'At 240 rpm the rotor turns 4 times a second, so 1P = 4 Hz and 3P = 12 Hz.',
        ],
        formula: ['1P = rpm / 60', '3P = 3 × 1P'],
        inProject: 'The 4 Hz rotation peak is visible in the bladed-rotor spectrum on the dashboard (3 s signals), but not in the turbine\'s 0.1 s windows, because their frequency resolution is only 10 Hz.',
        viva: {
          q: 'Your rotor turns at 240 rpm. At what frequencies do you expect imbalance and blade-pass effects?',
          a: '240 / 60 = 4 Hz for 1P, where imbalance acts, and 3 × 4 = 12 Hz for 3P, the blade-pass frequency.',
        },
      },
      {
        id: 'imbalance',
        title: 'Mass imbalance',
        priority: 3,
        explain: [
          'An extra mass on one blade pulls outward as the rotor turns. This rotating force shakes the rotor once per turn, at 1P, and grows with the square of the speed.',
          'In the dataset the extra mass is 5 g at 0.18 m. At 240 rpm that force is only about 0.57 N, which is tiny. That helps explain why imbalance is hard to tell apart from other faults.',
        ],
        formula: ['F = m · r · ω²', 'ω = 2π · (rpm / 60)', '0.005 × 0.18 × 25.1² ≈ 0.57 N'],
        inProject: 'In the confusion matrix, imbalance is often mistaken for erosion and twist.',
        viva: {
          q: 'Calculate the imbalance force in your dataset.',
          a: 'F = m·r·ω². m = 0.005 kg, r = 0.18 m, ω = 2π × 4 ≈ 25.1 rad/s, so F ≈ 0.005 × 0.18 × 631 ≈ 0.57 N, a very small force.',
        },
      },
      {
        id: 'crack',
        title: 'Crack & natural frequency',
        priority: 2,
        explain: [
          'A crack lowers the stiffness of the blade, and lower stiffness means a lower natural frequency.',
          'A "breathing" crack opens and closes as the blade turns, which is a nonlinear effect. It adds harmonics and sudden knocks, which show up as higher kurtosis and crest factor.',
        ],
        formula: ['f = (1 / 2π) · √(k / m)'],
        inProject: 'Crack is the fault our 5-class model recognises best after healthy (18 of 35 windows correct). On the rotor dataset, cracks at the tip, middle and root are told apart with about 98% accuracy.',
        viva: {
          q: 'How does a crack change the vibration?',
          a: 'It reduces stiffness k, so the natural frequency √(k/m)/2π drops. If it opens and closes it also adds impulsive, nonlinear content, which features like kurtosis and crest factor respond to.',
        },
      },
      {
        id: 'erosion-twist',
        title: 'Erosion & twist',
        priority: 2,
        explain: [
          'Erosion roughens the leading edge of the blade. It reduces lift and adds turbulence, which gives a small, spread-out change in the spectrum. It is the weakest signature of all the faults.',
          'Twist (pitch error) sets one blade at a different angle. That blade then carries a different aerodynamic load, which acts like an imbalance at 1P.',
        ],
        inProject: 'In the confusion matrix, 12 of 35 twist windows are predicted as imbalance. Both create a once-per-turn force, so they look alike.',
        viva: {
          q: 'Why does your model confuse twist with imbalance?',
          a: 'Both produce an extra force once per rotation (1P): imbalance from mass, twist from uneven aerodynamic load. In vibration they look alike, especially with only 0.5 s recordings.',
        },
      },
      {
        id: 'accelerometer',
        title: 'Piezoelectric accelerometer',
        priority: 3,
        explain: [
          'A small mass inside the sensor sits on a piezoelectric crystal. When the sensor accelerates, the mass presses on the crystal (F = m·a), and the crystal produces a charge proportional to that force.',
          'Dataset 1 uses a PCB 352C65 with a built-in amplifier (IEPE type). Its sensitivity is 100 mV per g, where 1 g = 9.81 m/s².',
        ],
        formula: ['F = m · a', 'output voltage = sensitivity × acceleration (100 mV/g)'],
        inProject: 'Our turbine signals are only about 0.005 g, which is about 0.5 mV out of the sensor, so the fault differences are very small.',
        viva: {
          q: 'How does an accelerometer measure vibration?',
          a: 'A seismic mass presses on a piezoelectric crystal with force F = m·a. The crystal\'s charge is proportional to that force, so the output voltage follows acceleration. Ours gives 100 mV per g.',
        },
      },
      {
        id: 'hum',
        title: '50 Hz hum & induction generator',
        priority: 3,
        explain: [
          'The strongest peaks in the turbine spectrum are at exactly 50, 100 and 150 Hz. That is the mains frequency and its harmonics, which is electrical, not mechanical.',
          'Magnetic pull is proportional to B², and B² pulses twice per electrical cycle. That is why electrical machines vibrate at 2 × 50 = 100 Hz.',
          'Because the hum level differed between the conditions, the model could have used it as a shortcut. We tested this by filtering the hum out and retraining.',
        ],
        formula: ['magnetic force ∝ B² → vibrates at 2 × f_supply = 100 Hz'],
        inProject: 'With 50/100/150/200 Hz removed, detection only drops from 98% to 95%. Fault-type accuracy drops from 49% to 41%.',
        viva: {
          q: 'What is the big 50 Hz peak, and does your model depend on it?',
          a: 'It is the electrical supply frequency and its harmonics, from the generator\'s magnetic forces or electrical pickup. We notched it out and retrained: detection stayed at 95%, so detection is mostly mechanical. Fault-type identification partly relied on the hum.',
        },
      },
    ],
  },
  {
    id: 'signal',
    title: 'Signal processing',
    subtitle: 'sampling, FFT, filtering',
    topics: [
      {
        id: 'sampling',
        title: 'Sampling rate',
        priority: 3,
        explain: [
          'The data-acquisition card measures the sensor voltage at regular intervals. 1000 Hz means one sample every millisecond.',
          'A file of 500 samples therefore covers 0.5 s.',
        ],
        formula: ['duration = N / fs', '500 / 1000 = 0.5 s'],
        inProject: 'Both datasets are sampled at 1 kHz. The API rejects a signal with the wrong fs (HTTP 422).',
        viva: {
          q: 'How long is a 100-sample window at 1 kHz?',
          a: '100 / 1000 = 0.1 s.',
        },
      },
      {
        id: 'nyquist',
        title: 'Nyquist & aliasing',
        priority: 3,
        explain: [
          'A sampled signal can only represent frequencies up to half the sampling rate (the Nyquist frequency). At 1 kHz that is 500 Hz.',
          'A faster vibration does not just disappear: it folds back and pretends to be a lower frequency. That is aliasing, and it is prevented with a low-pass (anti-alias) filter before sampling.',
          'Try it in the demo: set the signal to 700 Hz and watch the samples trace out a 300 Hz wave.',
        ],
        formula: ['f_max = fs / 2', 'apparent f = |f − round(f / fs) · fs|'],
        inProject: 'Our spectra stop at 500 Hz. The paper doesn\'t say whether an anti-alias filter was used, so if asked, say so.',
        viva: {
          q: 'What happens to a 700 Hz vibration sampled at 1 kHz?',
          a: 'It is above the Nyquist limit of 500 Hz, so it aliases: the samples look like a |700 − 1000| = 300 Hz signal. It has to be filtered out before sampling.',
        },
        demo: 'aliasing',
      },
      {
        id: 'fft',
        title: 'DFT and FFT',
        priority: 3,
        explain: [
          'Any signal can be written as a sum of sine waves. The DFT measures how strong each frequency is in N samples. The FFT is a fast algorithm for the same calculation.',
          'For a real signal we keep the N/2 + 1 frequencies from 0 to fs/2 (numpy\'s rfft).',
        ],
        formula: ['X[k] = Σₙ x[n] · e^(−j2πkn/N)', 'FFT cost: N log N instead of N²'],
        inProject: 'spectrum() in features.py, used for the 11 frequency features and for the dashboard\'s spectrum chart.',
        viva: {
          q: 'Why use the FFT instead of computing the DFT directly?',
          a: 'It gives exactly the same result in O(N log N) operations instead of O(N²), so it is much faster for long signals.',
        },
      },
      {
        id: 'resolution',
        title: 'Frequency resolution',
        priority: 3,
        explain: [
          'The spacing between FFT frequencies is Δf = fs / N. More samples give finer frequency detail, but you wait longer for them. This is the time–frequency trade-off.',
          'In the demo, try N = 100 and then N = 3000, and watch the 4 Hz and 12 Hz peaks appear.',
        ],
        formula: ['Δf = fs / N', 'N = 100 → 10 Hz, N = 500 → 2 Hz, N = 3000 → 0.33 Hz'],
        inProject: 'This is why the turbine\'s 0.1 s windows can\'t see the 4 Hz rotation, while the 3 s rotor demo signals show it clearly.',
        viva: {
          q: 'Why can\'t your 100-sample windows detect the 4 Hz rotation frequency?',
          a: 'Their resolution is Δf = 1000 / 100 = 10 Hz, so a 4 Hz component falls in the lowest bins together with the DC offset. You need about 1 s of data or more to separate 4 Hz cleanly.',
        },
        demo: 'resolution',
      },
      {
        id: 'hann',
        title: 'Windowing & leakage (Hann)',
        priority: 2,
        explain: [
          'Cutting a piece out of a signal creates sudden jumps at its edges, and these jumps smear energy into neighbouring frequencies. This is called spectral leakage.',
          'A Hann window fades the signal smoothly to zero at both ends. We then scale by 2/Σw so that a pure tone still shows its true amplitude.',
        ],
        formula: ['w[n] = 0.5 − 0.5 · cos(2πn / (N − 1))', 'amplitude = |FFT(x·w)| · 2 / Σw'],
        inProject: 'spectrum() in features.py. A test checks that a 70 Hz tone lands in the right band.',
        viva: {
          q: 'Why do you multiply by a Hann window before the FFT?',
          a: 'To reduce spectral leakage: a cut-out piece has abrupt edges that spread energy across frequencies. The Hann window tapers the edges, and we rescale so amplitudes stay correct.',
        },
      },
      {
        id: 'dc',
        title: 'Removing the DC offset',
        priority: 2,
        explain: [
          'Each window\'s average value is subtracted before computing features. The offset comes from sensor bias and the recording session, not from the fault.',
          'In this dataset the healthy recordings had a consistently different offset, so leaving it in would have let the model "cheat".',
        ],
        formula: ['x′[n] = x[n] − mean(x)'],
        inProject: 'make_windows() in windowing.py, and _windows() in inference.py.',
        viva: {
          q: 'Why remove the mean from each window?',
          a: 'The DC offset reflects sensor bias and session, not the fault. Healthy files had a different offset, so keeping it could let the model classify by offset rather than vibration.',
        },
      },
      {
        id: 'notch',
        title: 'Notch filter',
        priority: 3,
        explain: [
          'A notch filter removes a narrow band of frequencies around f0 and leaves everything else untouched. We use an IIR notch with Q = 10, so at 50 Hz it removes a band about 5 Hz wide.',
          'filtfilt runs the filter forwards and then backwards, which cancels the phase shift.',
        ],
        formula: ['bandwidth ≈ f0 / Q = 50 / 10 = 5 Hz'],
        inProject: 'remove_mains() in experiment.py, used for the 50 Hz robustness test.',
        viva: {
          q: 'How did you test whether the model relies on the 50 Hz hum?',
          a: 'We removed 50, 100, 150 and 200 Hz with IIR notch filters (Q = 10, zero-phase filtfilt) and retrained. Detection only fell from 98% to 95%, so detection is mostly based on mechanical vibration.',
        },
      },
    ],
  },
  {
    id: 'features',
    title: 'Features',
    subtitle: '22 numbers per channel',
    topics: [
      {
        id: 'why-features',
        title: 'Why hand-made features',
        priority: 3,
        explain: [
          'A 100-sample window becomes 22 numbers: 11 from the time domain and 11 from the frequency domain. Each number means something physical.',
          'Hand-made features work with little data and can be explained. A CNN learns its own features instead, but it needs much more data.',
        ],
        inProject: 'features.py. The API uses the same function, so the model never sees features computed differently from training ("training–serving skew").',
        viva: {
          q: 'Why not give the raw samples straight to the classifier?',
          a: 'With only 35 recordings, 100 raw samples per window is too many inputs to learn from. 22 physically meaningful features compress the information. Our CNN on raw signals did worse on this data (42% vs 49%).',
        },
      },
      {
        id: 'rms',
        title: 'RMS',
        priority: 3,
        explain: [
          'Root mean square: square every sample, average the squares, then take the square root. It measures the vibration\'s overall energy.',
          'For a sine wave of amplitude A, RMS = A/√2. The tests check exactly this.',
        ],
        formula: ['RMS = √( Σ x² / N )'],
        inProject: 'The single most important feature for detection. Healthy windows sit around 0.0037 g, faults at 0.0045 g and above (boxplot, section 5 of How the Model Works).',
        viva: {
          q: 'Which feature best separates healthy from faulty, and why?',
          a: 'RMS. Every fault adds vibration energy, so faulty windows have higher RMS. Stage 1\'s largest weights are on RMS, standard deviation and peak.',
        },
        demo: 'features',
      },
      {
        id: 'kurtosis',
        title: 'Kurtosis',
        priority: 3,
        explain: [
          'Kurtosis measures how "spiky" a signal is. Smooth random noise gives about 3; sudden knocks push it much higher, because they are raised to the 4th power.',
          'Add spikes in the demo and watch kurtosis jump while RMS barely moves.',
        ],
        formula: ['Kurtosis = E[(x − μ)⁴] / σ⁴', '≈ 3 for Gaussian noise'],
        inProject: 'A time-domain feature. Healthy windows actually have slightly higher kurtosis, because their quieter signal makes occasional peaks stand out more.',
        viva: {
          q: 'What value of kurtosis does random noise give, and why does a crack raise it?',
          a: 'About 3. A crack causes impulsive knocks, and because kurtosis uses the 4th power, a few large values dominate and push it well above 3.',
        },
        demo: 'features',
      },
      {
        id: 'crest',
        title: 'Crest factor & other time features',
        priority: 2,
        explain: [
          'Crest factor = peak / RMS: how far the largest swing sticks out above the typical level.',
          'The other time features are the mean, standard deviation, peak, peak-to-peak, skewness (lopsidedness), and the shape, impulse and clearance factors (ratios that respond to impacts).',
        ],
        formula: ['crest = peak / RMS', 'shape = RMS / mean|x|', 'impulse = peak / mean|x|'],
        inProject: 'Checked in the tests: a sine wave must give crest = √2 ≈ 1.41.',
        viva: {
          q: 'What crest factor does a pure sine wave have?',
          a: 'Its peak is A and its RMS is A/√2, so crest = √2 ≈ 1.41.',
        },
        demo: 'features',
      },
      {
        id: 'centroid',
        title: 'Spectral centroid & spread',
        priority: 3,
        explain: [
          'The centroid is the "centre of mass" of the spectrum: the average frequency, weighted by power. Spread is how widely the power is spread around that centre.',
          'If a fault shifts energy toward higher frequencies, the centroid moves up.',
        ],
        formula: ['centroid = Σ f · P(f) / Σ P(f)', 'spread = √( Σ (f − centroid)² · P(f) / Σ P(f) )'],
        inProject: 'Spectral spread at blades 1 and 3 is among the Random Forest\'s top features on the rotor dataset.',
        viva: {
          q: 'What does the spectral centroid tell you?',
          a: 'Where the vibration energy sits on average in frequency. A higher centroid means relatively more high-frequency vibration.',
        },
      },
      {
        id: 'entropy',
        title: 'Spectral entropy & band energies',
        priority: 2,
        explain: [
          'Spectral entropy measures how spread out the power is: 0 means all energy at one frequency, 1 means energy spread evenly like white noise.',
          'Band energies are the share of total power in six bands: 0–10, 10–25, 25–50, 50–100, 100–200 and 200–500 Hz.',
        ],
        formula: ['H = −Σ p · log₂ p / log₂ K   (p = power share per bin)', 'band share = P(band) / P(total)'],
        inProject: 'In the example window, 67% of the power is above 200 Hz (band_200_500 = 0.67).',
        viva: {
          q: 'What does a spectral entropy close to 1 mean?',
          a: 'The power is spread almost evenly across frequencies, like white noise, with no dominant tone.',
        },
      },
    ],
  },
  {
    id: 'models',
    title: 'Classical models',
    subtitle: 'how a decision is computed',
    topics: [
      {
        id: 'supervised',
        title: 'Supervised classification',
        priority: 3,
        explain: [
          'We have examples with known answers (labels). The model learns rules that map features to labels, then applies them to new data.',
          'Classification means the answer is a category, such as healthy or crack.',
        ],
        inProject: 'Turbine: 5 classes. Rotor: 10 classes. Stage 1: 2 classes (healthy vs fault).',
        viva: {
          q: 'Is your problem supervised or unsupervised, classification or regression?',
          a: 'Supervised classification: every recording has a known condition label, and we predict a category.',
        },
      },
      {
        id: 'zscore',
        title: 'Standardisation',
        priority: 2,
        explain: [
          'Features have very different scales: RMS is about 0.004 while the centroid is about 300. Standardising gives each feature mean 0 and standard deviation 1.',
          'The mean and standard deviation are learned from the training data only. That happens inside a scikit-learn Pipeline, so test data can\'t leak into them.',
        ],
        formula: ['z = (x − μ_train) / σ_train'],
        inProject: 'Logistic Regression, SVM and kNN all use StandardScaler. Random Forest doesn\'t need it.',
        viva: {
          q: 'Why does SVM need scaling but Random Forest doesn\'t?',
          a: 'SVM and kNN use distances, so large-scale features would dominate. Random Forest only asks threshold questions ("is RMS > 0.0042?"), which work the same at any scale.',
        },
      },
      {
        id: 'logreg',
        title: 'Logistic Regression',
        priority: 3,
        explain: [
          'It computes a weighted sum of the standardised features. The sigmoid then turns that score into a probability between 0 and 1. With more than two classes, softmax gives one probability per class.',
          'Training finds the weights that minimise cross-entropy loss.',
        ],
        formula: ['s = w · z + b', 'p = 1 / (1 + e^(−s))', 'softmax: pᵢ = e^(sᵢ) / Σⱼ e^(sⱼ)'],
        inProject: 'Our production turbine model, used for both stages. With only 35 recordings, the simplest model scored best.',
        viva: {
          q: 'Why did you choose Logistic Regression over Random Forest for the turbine?',
          a: 'It scored best under honest testing: 98.3% detection and 49% type, vs 46% for Random Forest. With very little data, simpler models generalise better, and its weights are easy to interpret.',
        },
        demo: 'sigmoid',
      },
      {
        id: 'two-stage',
        title: 'Two-stage design',
        priority: 3,
        explain: [
          'Stage 1 answers "is something wrong?" (healthy vs fault, alarm if P(fault) ≥ 0.5). Stage 2 suggests which fault it is.',
          'Detection is reliable (98%) and fault type is not (49%), so the dashboard shows the type only as a suggestion. Real monitoring systems work the same way: detect first, then an engineer inspects.',
        ],
        inProject: 'The predict() output has a status, a fault_probability, a label and diagnosis_reliability = "low".',
        viva: {
          q: 'Why split the model into two stages?',
          a: 'Detection and diagnosis have very different reliability. One alarm we can trust (98%) is more useful than one 5-way answer that is right half the time. Stage 2 is shown as a suggestion.',
        },
      },
      {
        id: 'svm',
        title: 'SVM & kNN',
        priority: 2,
        explain: [
          'SVM finds the boundary with the widest margin between classes. C controls how strictly it fits the training data. The RBF kernel lets the boundary curve, and γ sets how wiggly it can be.',
          'kNN classifies a point by a majority vote of its k nearest training points.',
        ],
        formula: ['RBF kernel: K(a, b) = e^(−γ‖a − b‖²)'],
        inProject: 'Comparison models in experiment.py. On the 5-class turbine task, SVM scored about 49%, level with Logistic Regression.',
        viva: {
          q: 'What does C control in an SVM?',
          a: 'The trade-off between a wide margin and fitting every training point. A large C fits training points strictly (risk of overfitting); a small C allows some mistakes for a wider, more general margin.',
        },
      },
      {
        id: 'rf',
        title: 'Random Forest',
        priority: 3,
        explain: [
          'A decision tree asks yes/no questions about the features. Each split is chosen to make the resulting groups as pure as possible (Gini impurity).',
          'A forest trains 300 trees, each on a random sample of the data and with random subsets of features, and lets them vote. Individual trees make different mistakes, and the vote cancels many of them out.',
        ],
        formula: ['Gini = 1 − Σ pᵢ²', 'P(class) = trees voting for it / 300'],
        inProject: 'Our production rotor model: 66 features, 300 trees, 97.1% in 5-fold time-block CV.',
        viva: {
          q: 'Why is a forest better than a single decision tree?',
          a: 'A single deep tree memorises its training data. Training many trees on random samples and feature subsets makes their errors different, so the majority vote is much more stable and accurate.',
        },
      },
      {
        id: 'soft-vote',
        title: 'Combining windows (soft voting)',
        priority: 2,
        explain: [
          'A recording is cut into windows, and each window gets its own probabilities. The final verdict averages these probabilities across all the windows.',
          'Averaging is more stable than trusting any single 0.1 s window.',
        ],
        formula: ['P(class | recording) = mean over windows of P(class | window)'],
        inProject: '_avg_proba() in inference.py. "windows_analysed" in the API response tells you how many windows were averaged.',
        viva: {
          q: 'How do you get one answer for a whole recording?',
          a: 'We predict each window separately and average the class probabilities over all of them (soft voting). The class with the highest average wins.',
        },
      },
    ],
  },
  {
    id: 'dl',
    title: 'Deep learning',
    subtitle: 'the 1D CNN',
    topics: [
      {
        id: 'neuron',
        title: 'Neuron & activation',
        priority: 2,
        explain: [
          'A neuron computes a weighted sum of its inputs plus a bias, then passes it through an activation function.',
          'ReLU keeps positive values and sets negatives to 0. Without a nonlinear activation, stacking layers would still be just one linear function.',
        ],
        formula: ['y = f(w · x + b)', 'ReLU(x) = max(0, x)'],
        inProject: 'Every convolution layer in our CNN uses ReLU. The output layer uses softmax.',
        viva: {
          q: 'Why do neural networks need activation functions?',
          a: 'A stack of linear layers collapses into a single linear function. Nonlinear activations like ReLU let the network learn curved decision boundaries.',
        },
      },
      {
        id: 'gd',
        title: 'Loss & gradient descent',
        priority: 3,
        explain: [
          'Cross-entropy loss measures how wrong the predicted probabilities are, and it heavily punishes confident mistakes. Training repeatedly nudges every weight in the direction that lowers the loss.',
          'Backpropagation works out each weight\'s share of the error. Adam is a version of gradient descent that adapts the step size for each weight.',
        ],
        formula: ['L = −log p(true class)', 'w ← w − η · ∂L/∂w   (η = learning rate = 0.001)'],
        inProject: 'The CNN is trained with Adam, sparse categorical cross-entropy and early stopping (patience 5).',
        viva: {
          q: 'What happens if the learning rate is too large?',
          a: 'The updates overshoot the minimum, so the loss bounces around or diverges. Too small, and training is very slow.',
        },
      },
      {
        id: 'conv',
        title: 'Convolution = learned FIR filter',
        priority: 3,
        explain: [
          'A convolution slides a small filter along the signal and takes a weighted sum at each position. In signals and systems terms, that is an FIR filter.',
          'The difference is that a CNN learns the filter coefficients from the data instead of us designing them.',
        ],
        formula: ['y[n] = Σₖ w[k] · x[n + k]'],
        inProject: 'Our first layer learns 16 filters of length 7, the second 32 of length 5, and the third 64 of length 3.',
        viva: {
          q: 'How is a convolution layer related to what you learned in signals and systems?',
          a: 'Each filter is an FIR filter: a weighted sum of neighbouring samples. The CNN learns the filter coefficients by gradient descent instead of having them designed by hand.',
        },
      },
      {
        id: 'cnn-arch',
        title: 'Our CNN architecture',
        priority: 3,
        explain: [
          'Conv1D(16, 7) → BatchNorm → MaxPool → Conv1D(32, 5) → BatchNorm → MaxPool → Conv1D(64, 3) → GlobalAveragePooling → Dropout(0.3) → Dense + softmax.',
          'Batch normalisation stabilises training. Max pooling halves the length. Global average pooling turns each filter\'s output into one number. Dropout randomly switches off 30% of the units during training to reduce memorising.',
        ],
        inProject: 'cnn.py, written with Keras 3 so it runs on TensorFlow (Kaggle), JAX or PyTorch.',
        viva: {
          q: 'What does the dropout layer do?',
          a: 'During training it randomly switches off 30% of the units, so the network can\'t rely on any single one. This reduces overfitting. It is turned off when predicting.',
        },
      },
      {
        id: 'cnn-result',
        title: 'Why the CNN lost, then matched',
        priority: 3,
        explain: [
          'On the turbine dataset (35 recordings), the CNN scored worse than the classical models: 42% vs 49% for the fault type, and 95.4% vs 98.3% for detection. Deep learning needs a lot of data.',
          'On the rotor dataset (76,800 recordings), it matched Random Forest at 99.8% on held-out blocks, without any hand-made features.',
        ],
        inProject: 'Results summary graph (section 14 of How the Model Works).',
        viva: {
          q: 'Did deep learning fail in your project?',
          a: 'No. It behaved as expected: with 35 recordings it overfits and loses to simpler models, and with 76,800 it learns features as good as hand-made ones. The amount of data decides which approach wins.',
        },
      },
    ],
  },
  {
    id: 'eval',
    title: 'Evaluation',
    subtitle: 'proving it honestly',
    topics: [
      {
        id: 'leakage',
        title: 'Train/test split & leakage',
        priority: 3,
        explain: [
          'A model must be scored on data it never saw during training. Leakage happens when test information sneaks into training, and the score looks far better than it really is.',
          'Here, windows cut from the same recording are near-copies of each other. If some of them land in training and others in testing, the model recognises the recording instead of the fault.',
        ],
        inProject: 'Same data, same Random Forest: an honest split gives 46%, a leaky split gives 85%.',
        viva: {
          q: 'Many papers report 95%+ on data like this. Why is yours lower?',
          a: 'We measured the effect directly: with overlapping windows and a random split, our own score jumps from 46% to 85%. Honest evaluation keeps every recording and every wind speed entirely on one side of the split.',
        },
      },
      {
        id: 'loso',
        title: 'Leave-one-wind-speed-out',
        priority: 3,
        explain: [
          'There are 7 folds. In each fold we train on 6 wind-speed levels and test on the 7th, then repeat until every level has been the test set once.',
          'Each condition was recorded at slightly different speeds, so recordings are grouped by speed rank (slowest = 1 … fastest = 7) rather than by the exact speed.',
        ],
        inProject: 'evaluate(…, "speed") in experiment.py. Every turbine number we report uses it.',
        viva: {
          q: 'Why hold out a whole wind speed instead of a random 20%?',
          a: 'It tests what matters in practice: whether the model works at an operating condition it hasn\'t seen. It also keeps all windows of a recording together, which prevents leakage.',
        },
      },
      {
        id: 'blocks',
        title: 'Time-block CV & effective sample size',
        priority: 3,
        explain: [
          'In the rotor dataset, files with consecutive numbers continue each other in time, so whole blocks of time are held out together.',
          'Effective sample size: 175 windows come from only 35 independent recordings. Windows from the same recording are not independent examples.',
        ],
        inProject: 'Rotor: 97.1% in 5-fold time-block CV. On the last time block, held out from training and used for the dashboard demos: 90.6%.',
        viva: {
          q: 'You have 175 windows. Is that your sample size?',
          a: 'No. The 175 windows come from 35 recordings, and windows from one recording share its session, mounting and wind, so they are not independent. The effective sample size is 35.',
        },
      },
      {
        id: 'metrics',
        title: 'Accuracy, precision, recall, F1',
        priority: 3,
        explain: [
          'Precision: of the windows we flagged as faulty, how many really were. Recall: of the windows that really were faulty, how many we caught. F1 combines the two.',
          'For safety, recall on faults matters most, because a missed fault is far more costly than a false alarm.',
        ],
        formula: ['precision = TP / (TP + FP)', 'recall = TP / (TP + FN)', 'F1 = 2 · P · R / (P + R)'],
        inProject: 'Stage 1 caught 139 of 140 faulty windows (fault recall 99.3%).',
        viva: {
          q: 'Why isn\'t accuracy enough on its own?',
          a: 'With imbalanced classes, a model that always says "fault" scores 80% accuracy on our turbine data (140 of 175 windows are faulty) while being useless. Precision and recall show which kind of mistake it makes.',
        },
      },
      {
        id: 'confusion',
        title: 'Confusion matrix & chance level',
        priority: 3,
        explain: [
          'Rows are the true class and columns are the predicted class. The diagonal is correct, and every off-diagonal cell is a specific mix-up.',
          'Chance level is what random guessing scores: 1/K for K balanced classes. Compare every result against it.',
        ],
        formula: ['chance = 1 / K → 50%, 20%, 10%'],
        inProject: 'Turbine 5-class: 49% vs 20% chance. Imbalance ↔ erosion and twist → imbalance are the main mix-ups.',
        viva: {
          q: 'Is 49% good or bad?',
          a: 'It is about 2.5 times chance (20%), so the model learned something real, but it isn\'t reliable enough to act on. That\'s why fault type is shown only as a suggestion.',
        },
      },
      {
        id: 'pca',
        title: 'PCA (for visualisation)',
        priority: 2,
        explain: [
          'PCA finds the directions in which the data varies most. Projecting onto the first two lets us draw 22-dimensional data on a flat plot.',
          'We use it only for the pictures. The models use all 22 features.',
        ],
        inProject: 'In the turbine plot, healthy forms its own cluster while the faults overlap. In the rotor plot, all 10 conditions separate.',
        viva: {
          q: 'Did you use PCA to train your models?',
          a: 'No, only to visualise the feature space. The first two components capture 46% of the variation for the turbine, enough to show the cluster structure.',
        },
      },
      {
        id: 'limits',
        title: 'Limitations',
        priority: 3,
        explain: [
          'Each fault exists at only one severity, so early-stage detection can\'t be claimed. Both datasets are lab-scale. Recordings from different sessions may differ for reasons unrelated to the fault.',
          'Other quirks: the twist files were exported differently, the wind speeds in the files differ from the paper\'s table, and dataset 2 is a rotor bench, not a wind turbine.',
        ],
        inProject: 'All of these are stated in the report and README, with future work for each.',
        viva: {
          q: 'Can your system detect faults at an early stage?',
          a: 'Not with this data: each fault exists at only one severity. That is future work. A public dataset with four imbalance severity levels exists and could test it.',
        },
      },
    ],
  },
  {
    id: 'system',
    title: 'System',
    subtitle: 'from model to product',
    topics: [
      {
        id: 'fastapi',
        title: 'FastAPI & validation',
        priority: 3,
        explain: [
          'REST endpoints: /predict (JSON), /predict/file (CSV upload), /models, /samples and /stream. Pydantic checks the shape of each request.',
          'The models are loaded once at start-up. CPU-heavy work runs in a thread so the server stays responsive.',
        ],
        inProject: 'Bad input (too short, NaN values, wrong sampling rate or channel count) returns HTTP 422 with the reason. A prediction takes about 17 ms.',
        viva: {
          q: 'What happens if someone sends a 50-sample signal to the turbine model?',
          a: 'predict() raises InvalidSignal ("needs at least 100 samples") and the API returns HTTP 422 with that message, instead of producing a meaningless prediction.',
        },
      },
      {
        id: 'bundle',
        title: 'Model bundle & version pinning',
        priority: 2,
        explain: [
          'Each .joblib file stores the trained model together with its window length, sampling rate, feature list, version and honest test scores. This stops the API from feeding a model the wrong input.',
          'scikit-learn is pinned to the same version for training and serving, because a model saved with one version may break or behave differently in another.',
        ],
        inProject: 'models/turbine.joblib (3 KB) and models/blade_crack.joblib (8 MB). GET /api/v1/models shows the stored metrics.',
        viva: {
          q: 'Why pin the scikit-learn version?',
          a: 'The pickled model depends on scikit-learn internals. Loading it with a different version can fail or silently change predictions.',
        },
      },
      {
        id: 'sse',
        title: 'Live stream (Server-Sent Events)',
        priority: 2,
        explain: [
          'The live monitor replays a recording window by window, as if a sensor were streaming. Server-Sent Events are a simple one-way server → browser stream over HTTP.',
          'WebSockets would only be needed for two-way communication.',
        ],
        inProject: 'GET /api/v1/stream/{id}. The dashboard\'s Live monitor plots each window and its verdict.',
        viva: {
          q: 'Why SSE instead of WebSockets?',
          a: 'Data only flows from server to browser, so SSE is enough. It is plain HTTP, simpler to implement and reconnects automatically.',
        },
      },
      {
        id: 'frontend',
        title: 'Dashboard & deployment',
        priority: 2,
        explain: [
          'Vite + React + TypeScript + Tailwind + Recharts. We chose Vite over Next.js because this is a single-page client with no SEO or server-rendering needs.',
          'FastAPI also serves the built dashboard, so the whole system is one Docker image (a multi-stage build) at one URL.',
        ],
        inProject: 'frontend/ and the root Dockerfile. 28 automated tests cover the ML code and every API endpoint.',
        viva: {
          q: 'Why serve Logistic Regression and Random Forest in the API, and not the CNN?',
          a: 'They are tiny files with millisecond predictions and need no heavy deep-learning library in the server image. The CNN only matched Random Forest on the big dataset, so it isn\'t worth the extra weight in production.',
        },
      },
    ],
  },
]

export const ALL_TOPICS = BRANCHES.flatMap((b) => b.topics.map((t) => ({ ...t, branch: b })))
