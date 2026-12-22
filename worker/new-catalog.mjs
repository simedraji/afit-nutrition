// Product information transcribed from the supplied packaging.
// Each photo number corresponds to the supplied photo sequence.
const rows = [
  ['coudiere-king-5504','Coudière King of Kings 5504','King of Kings','accessoires','Coudière','','Coudière de sport noire avec sangle enveloppante pour ajuster le maintien du coude. Référence 5504.'],
  ['hand-grip-fafa-tf3301','Hand Grip FAFA TF3301','FAFA','accessoires','Pince de musculation','','Pince à ressort pour travailler la force de préhension et les avant-bras. Modèle TF3301.'],
  ['protege-barre-fafa','Protection de barre FAFA','FAFA','accessoires','Protection de barre','','Mousse de protection à placer autour de la barre pour améliorer le confort lors des exercices de musculation.'],
  ['genouillere-king-5203','Genouillère King of Kings 5203','King of Kings','accessoires','Genouillère','','Genouillère de sport noire et verte avec sangles enveloppantes pour ajuster le maintien pendant l’entraînement. Référence 5203.'],
  ['shaker-shake-it-now','Shaker Shake It Now','Shake It Now','accessoires','Shaker','','Shaker noir avec couvercle, pratique pour mélanger et transporter ses boissons de nutrition sportive.'],
  ['gants-pakka','Gants de musculation Pakka','Pakka','accessoires','Gants de musculation','Taille S','Gants de musculation noirs et gris avec détails rouges et maintien au poignet. La photo présente la taille S.'],
  ['bande-maintien-fafa-bleue','Bande de maintien FAFA – Bleu','FAFA','accessoires','Bande de maintien','','Bande élastique de maintien FAFA Sport, noire à rayures bleues, pour les séances de musculation.'],
  ['bande-poignet-fafa','Bandes de poignet FAFA','FAFA','accessoires','Bandes de poignet','','Bandes de maintien des poignets noires à rayures rouges pour les exercices de musculation.'],
  ['ceinture-musculation','Ceinture de musculation noire','', 'accessoires','Ceinture de musculation','','Ceinture de musculation noire avec fermeture réglable pour le maintien du bas du dos pendant les exercices de force.'],
  ['sangle-cheville-livepro','Sangle de cheville LivePro','LivePro','accessoires','Sangle de cheville','','Sangle de cheville noire et rose avec anneau de fixation pour les exercices à la poulie.'],
  ['vit-c-hiro','Vit C #HIRØ.LAB','​#HIRØ.LAB','vitamines','Vitamine C','120 comprimés','Complément de vitamine C avec bioflavonoïdes et zinc. L’étiquette indique 1 000 mg par comprimé.'],
  ['corde-saut-livepro','Corde à sauter LivePro','LivePro','accessoires','Corde à sauter','','Corde à sauter avec poignées, adaptée aux séances de cardio, de coordination et d’échauffement.'],
  ['zinc-hiro','Zinc Picolinate #HIRØ.LAB','​#HIRØ.LAB','vitamines','Zinc','120 gélules','Complément de zinc picolinate, indiqué à 50 mg sur l’étiquette.'],
  ['ashwagandha-hiro','Ashwagandha 1000 #HIRØ.LAB','​#HIRØ.LAB','vitamines','Ashwagandha','90 gélules végétales','Complément à base d’ashwagandha. La référence 1000 figure sur l’étiquette.'],
  ['omega-3-hiro','Omega-3 #HIRØ.LAB','​#HIRØ.LAB','vitamines','Oméga-3','120 capsules','Complément d’oméga-3 contenant des acides gras EPA et DHA, en capsules molles.'],
  ['d3-k2-hiro','D3 + K2 MK7 #HIRØ.LAB','​#HIRØ.LAB','vitamines','Vitamines D et K','160 comprimés','Association de vitamines D3 et K2 MK7. L’étiquette indique 4 000 UI de vitamine D3.'],
  ['mega-omega-3-biotech','Mega Omega-3 BioTechUSA','BioTechUSA','vitamines','Oméga-3','90 capsules','Complément d’oméga-3 avec EPA, DHA et vitamine E, sous forme de capsules molles.'],
  ['vitamin-d3-now','Vitamin D-3 5,000 IU NOW','NOW','vitamines','Vitamine D','120 capsules','Vitamine D-3 haute puissance, 5 000 UI par capsule selon l’étiquette. Respecter les indications du fabricant et demander conseil à un professionnel de santé.'],
  ['zinc-picolinate-now','Zinc Picolinate 50 mg NOW','NOW','vitamines','Zinc','120 gélules végétales','Complément de zinc sous forme de picolinate, indiqué à 50 mg. Respecter les indications du fabricant.'],
  ['c-1000-now','Buffered C-1000 Complex NOW','NOW','vitamines','Vitamine C','90 comprimés','Complexe de vitamine C tamponnée avec 250 mg de bioflavonoïdes indiqués sur l’étiquette.'],
  ['creatine-biotech','100% Creatine Monohydrate BioTechUSA','BioTechUSA','creatine','Créatine monohydrate','500 g','Créatine monohydrate micronisée en poudre, sans arôme. Le pot indique 147 portions.'],
  ['one-a-day-biotech','One-A-Day BioTechUSA','BioTechUSA','vitamines','Multivitamines','100 comprimés','Complément multivitamines et minéraux en comprimés, avec calcium et L-méthylfolate.'],
  ['collagen-complex-dy','Collagen Complex DY Nutrition','DY Nutrition','vitamines','Collagène','300 g','Complexe de collagène en poudre, saveur raisin.'],
  ['hit-eaa-dy','HIT EAA DY Nutrition','DY Nutrition','acides-amines','Acides aminés essentiels','360 g','Complexe d’acides aminés essentiels avec vitamine B6, proposé en saveurs Cola et Bubblegum.',['Cola','Bubblegum']],
  ['zinc-now','Zinc 50 mg NOW','NOW','vitamines','Zinc','250 comprimés','Complément de zinc indiqué à 50 mg sur l’étiquette. Respecter les indications du fabricant.'],
  ['creatine-dy','Creatine Monohydrate DY Nutrition','DY Nutrition','creatine','Créatine monohydrate','300 g','Créatine monohydrate en poudre sans arôme.'],
  ['amino-fuel-applied','Amino Fuel Ultimate EAAs Applied Nutrition','Applied Nutrition','acides-amines','Acides aminés essentiels','','Mélange d’acides aminés essentiels en poudre, à préparer avec de l’eau. Saveurs Fruit Burst et Fruit Salad.',['Fruit Burst','Fruit Salad']],
  ['creatine-applied','Creatine Monohydrate Micronized Applied Nutrition','Applied Nutrition','creatine','Créatine monohydrate','','Créatine monohydrate micronisée en poudre, pour compléter une routine de nutrition sportive.'],
  ['mass-gainer-applied','Mass Gainer Body Fuel Applied Nutrition','Applied Nutrition','gainers','Gainer','6 kg','Mélange en poudre de protéines et glucides avec créatine ajoutée. Saveurs Strawberry Milkshake et White Chocolate Pistachio.',['Strawberry Milkshake','White Chocolate Pistachio']],
  ['whey-lazar','Whey Concentrate Lazar Angelov','Lazar Angelov','proteines','Whey concentrée','2,27 kg','Protéine de lactosérum concentrée en poudre, saveur chocolat. Le pot indique 75 portions.'],
  ['glutamine-dy','The Glutamine DY Nutrition','DY Nutrition','acides-amines','L-glutamine','300 g','L-glutamine en poudre sans arôme, à mélanger à une boisson.'],
  ['isowhey-lazar','IsoWhey Lazar Angelov','Lazar Angelov','proteines','Whey isolate','1,6 kg','Protéine en poudre avec enzymes digestives, BCAA et L-glutamine. Le pot indique 22 g de protéines par portion et 64 portions.',['Marzipan','Mango Yogurt','Milk Chocolate','Salty Caramel']],
  ['creapure-everstrong','Creatine Creapure Everstrong Nutrition','Everstrong Nutrition','creatine','Créatine monohydrate','500 g','Créatine Creapure en poudre sans arôme, en sachet refermable.'],
  ['game-changer-mass-dy','Game Changer Mass DY Nutrition','DY Nutrition','gainers','Gainer','3 kg','Gainer en poudre à base de protéines et glucides, saveur fraise. Contient de la caféine selon l’étiquette.']
];

export const catalog = rows.map(([id,name,brand,group,type,size,description,flavors],i) => ({
  id:'nouveau-'+id, name, brand:brand.replace(/\u200b/g,'') || 'Sans marque indiquée', group,type,size,description,
  image:'/assets/new-catalog/'+String(i+1).padStart(2,'0')+'.jpg', flavors:flavors || []
}));
