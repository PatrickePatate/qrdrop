use laravel::testing::prelude::*;

const ROOM: &str = "/api/rooms/0123456789abcdef0123456789abcdef";

#[laravel::test]
async fn the_send_and_receive_pages_render(app: Application) {
    app.get("/").await.assert_ok();
    app.get("/r/0123456789abcdef").await.assert_ok();
}

#[laravel::test]
async fn a_signal_is_read_back_once(app: Application) {
    app.get(format!("{ROOM}/offer")).await.assert_not_found();

    app.put(format!("{ROOM}/offer"))
        .json(json!({ "sdp": "v=0\r\n" }))
        .await
        .assert_ok();

    app.get(format!("{ROOM}/offer"))
        .await
        .assert_ok()
        .assert_json(json!({ "sdp": "v=0\r\n" }));
    app.get(format!("{ROOM}/offer")).await.assert_not_found();
    app.get(format!("{ROOM}/answer")).await.assert_not_found();
}

#[laravel::test]
async fn a_stored_signal_cannot_be_replaced(app: Application) {
    app.put(format!("{ROOM}/answer"))
        .json(json!({ "sdp": "v=0\r\n" }))
        .await
        .assert_ok();

    app.put(format!("{ROOM}/answer"))
        .json(json!({ "sdp": "evil" }))
        .await
        .assert_status(409);

    app.get(format!("{ROOM}/answer"))
        .await
        .assert_json(json!({ "sdp": "v=0\r\n" }));
}

#[laravel::test]
async fn signals_reject_unknown_kinds_and_bad_rooms(app: Application) {
    app.put(format!("{ROOM}/secret"))
        .json(json!({ "sdp": "v=0" }))
        .await
        .assert_not_found();
    app.put("/api/rooms/abc/offer")
        .json(json!({ "sdp": "v=0" }))
        .await
        .assert_not_found();
    app.put("/api/rooms/not-hex-but-long-enough/offer")
        .json(json!({ "sdp": "v=0" }))
        .await
        .assert_not_found();
    app.put(format!("{ROOM}/offer"))
        .json(json!({ "sdp": "" }))
        .await
        .assert_unprocessable();
}
