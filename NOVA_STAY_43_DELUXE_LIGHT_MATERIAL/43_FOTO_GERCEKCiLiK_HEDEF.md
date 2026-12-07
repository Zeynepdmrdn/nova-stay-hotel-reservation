# NOVA STAY — Deluxe oda için profesyonel 3D sanat teslim kriterleri

Bu paket teknik bir ışık ve PBR malzeme güncellemesidir. Fotoğraf gerçekçiliği için bir sonraki büyük sıçrama **tek bütünlüklü, sanat yönetimi yapılmış Blender/3D mekân üretimidir**. Referans görüntü final 3D model değildir.

## 9/10 görsel hedefi için gerekli profesyonel kaynaklar

- **Tam 3D mimari**: yatak, başlık, koltuk, TV konsolu, balkon çerçevesi, küpeşteler, perdeler, duvar, duvar lambaları, tüm köşeler; 360 derece her yönden gerçek geometri.
- **Fotogerçekçi tekstil**: çokgen ağ ile hacimli yorgan, doğal dikişli yastık, tek yönlü değil çift taraflı kumaş dokusu.
- **Doku/ışık**: her malzeme için albedo (sRGB), normal ve roughness (linear), gerekiyorsa AO; sabit mimari ışık bake ve hareketli objelerde gölge.
- **İç mimari tutarlılık**: tüm yönlerden aynı oda, sandalye kapıya/sohbete dönük; gerçek dünya ölçüleri, kapı ve dolaşım mesafeleri.
- **Model teslimi**: glTF 2.0 / GLB, mümkünse KTX2 sıkıştırılmış dokular, uygun LOD, collider proxy mesh ve atlas/bake. Kaynak/attribution bilgileri.
- **Performans**: mobilde tek karede ağır postprocessing yapmadan akıcı hareket; dinamik çözünürlük sınırı ve lazy loading.
- **Test**: kapıdan yatak başına, yataktan pencereye, pencereden geriye, yan profilden ve köşe açıdan ekran görüntüleri. Fiziksel yol kapanmamalı.

Yalnızca giriş açısından gerçekçi görünen bir sahne kabul edilmez. Bir fotoğrafta iyi duran fakat gezinirken perspektifi bozulmuş veya iki boyutlu duran öğeler başarısızdır.
