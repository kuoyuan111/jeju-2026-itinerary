# 澳門每日路線與離線街道圖

資料 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。本目錄的 [roads.json](roads.json) 和 [streets.json](streets.json) 是衍生資料庫，依 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 分享。來源為 [Geofabrik 澳門區域](https://download.geofabrik.de/asia/china/macau.html) 2026-12-26 的 OSM PBF。

## 使用範圍

- 每日地圖的步行和車行線是出發前的路網試算。沒有即時路況、逐向導航或現場勘查。費用、時間和行程表仍以原行程規劃為準。
- 圖釘標示景點。細虛線表示圖釘與可用路網的距離，不能推斷可以橫越。科學館約差 116 公尺。大三巴前地是拍照替代點，沒有無障礙保證。威尼斯人正門採東側候選點，出發前請向禮賓確認。
- [交通事務局的士站](https://www.dsat.gov.mo/dsat/taxi_station_info.aspx)、[科學館交通資訊](https://backend.msc.org.mo/zh/article-detail/10/traffic-guide) 與 [水舞間](https://www.cityofdreamsmacau.com/tc/house-of-dancing-water) 供核對站名與場館位置。車行接點由路網推算，未逐一核實上落客位置。
- 接駁車與室內僅顯示先後方向。私人行程、備忘、實際位置均不需要交給路由服務。連線時 Leaflet 向 OSM 取得畫面範圍內的圖磚。離線時直接繪製內嵌向量資料，不預抓線上圖磚。

## 如何更新

1. 更新澳門區域 PBF，核對 [行程地點](../trips/macao-2027.json) 和 [額外端點](runtime/roads.js)。用 Valhalla 3.9.3 建立當地路網，按有向起訖點逐段跑 pedestrian 或 auto。回程需單獨計算。保留每段的 polyline6 與公尺數。每筆以「起點-終點」命名，mode 為 walk 或 taxi，meters 為整數，line 為緯度在前的 polyline6 字串。
2. 從同一區域資料抽取及簡化陸地、公園、水域、建物和道路。streets.json 的 land、park、water、house 為面，main、road、access、foot 為線。每個物件是 [名稱, 座標串列]，每點是 [x, y]。經度為 113.5 + x / 100000，緯度為 22.1 + y / 100000。僅包含行程周邊地區。
3. 檢查出入口、換乘順序及路網落差。更新頁尾資料日期、離線版本和測試。執行 `npm test`，並在飛航模式確認離線底圖、站名、方向及圖卡。一般建置不需要路由引擎、PBF 或 API 金鑰。
